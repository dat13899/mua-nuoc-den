import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// HiDPI display scaling self-check (node, no browser): bundles
// src/display.ts (pure — no Phaser runtime) via check-entry.ts and asserts
// the DPR cap, the backing-store size math, the GL scissor math the patch
// relies on, and the source wiring in main.ts / display.ts.
//
// The mechanism (see src/display.ts): Phaser 3.90 has NO `resolution`
// config and its Scale Manager ignores `zoom` in RESIZE mode, so the canvas
// backing store is CSS-sized and phones (DPR 2-3) upscale it ~2-3x. The
// fix keeps renderer.width/height (and the projection matrix, and every
// game coordinate) in CSS pixels and makes only the drawing buffer
// physical: canvas.width/height = CSS x capped DPR, gl.viewport = physical,
// scissor rects scaled by DPR. Run: node scripts/check_display.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'display-bundle.mjs');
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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const { getEffectiveDpr, backingSize, MAX_DPR } = M;
const displaySrc = readFileSync('src/display.ts', 'utf8');
const mainSrc = readFileSync('src/main.ts', 'utf8');
// Negative ("does NOT ...") asserts must run on code only: the module
// header documents the rejected alternatives by name (e.g. it literally
// writes `renderer.resize(W, H)` in the WHY-NOT section), so comments
// would false-positive those checks.
const displayCode = displaySrc
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|\s)\/\/.*$/gm, '$1');

// --- DPR cap (pure helper) -----------------------------------------------
check('MAX_DPR is 2', MAX_DPR === 2, MAX_DPR);
check('DPR 1 -> 1', getEffectiveDpr({ devicePixelRatio: 1 }) === 1, getEffectiveDpr({ devicePixelRatio: 1 }));
check('DPR 2 -> 2', getEffectiveDpr({ devicePixelRatio: 2 }) === 2, getEffectiveDpr({ devicePixelRatio: 2 }));
check('DPR 2.5 -> 2 (capped)', getEffectiveDpr({ devicePixelRatio: 2.5 }) === 2, getEffectiveDpr({ devicePixelRatio: 2.5 }));
check('DPR 3 -> 2 (capped, 9x pixels would be too much)', getEffectiveDpr({ devicePixelRatio: 3 }) === 2, getEffectiveDpr({ devicePixelRatio: 3 }));
check('DPR 1.5 -> 1.5 (fractional kept)', approx(getEffectiveDpr({ devicePixelRatio: 1.5 }), 1.5), getEffectiveDpr({ devicePixelRatio: 1.5 }));
check('missing window -> 1', getEffectiveDpr(undefined) === 1, getEffectiveDpr(undefined));
check('null window -> 1', getEffectiveDpr(null) === 1, getEffectiveDpr(null));
check('no devicePixelRatio field -> 1', getEffectiveDpr({}) === 1, getEffectiveDpr({}));
check('NaN DPR -> 1', getEffectiveDpr({ devicePixelRatio: NaN }) === 1, getEffectiveDpr({ devicePixelRatio: NaN }));
check('DPR 0 -> 1 (never below CSS size)', getEffectiveDpr({ devicePixelRatio: 0 }) === 1, getEffectiveDpr({ devicePixelRatio: 0 }));
check('DPR 0.5 -> 1 (clamped up)', getEffectiveDpr({ devicePixelRatio: 0.5 }) === 1, getEffectiveDpr({ devicePixelRatio: 0.5 }));
check('DPR Infinity -> 1', getEffectiveDpr({ devicePixelRatio: Infinity }) === 1, getEffectiveDpr({ devicePixelRatio: Infinity }));

// --- backing-store size (pure helper) -------------------------------------
check('phone landscape 844x390 @2 -> 1688x780', eq(backingSize(844, 390, 2), { width: 1688, height: 780 }), JSON.stringify(backingSize(844, 390, 2)));
check('phone portrait 390x844 @2 -> 780x1688', eq(backingSize(390, 844, 2), { width: 780, height: 1688 }), JSON.stringify(backingSize(390, 844, 2)));
check('desktop 1920x1000 @1 -> unchanged (no-op)', eq(backingSize(1920, 1000, 1), { width: 1920, height: 1000 }), JSON.stringify(backingSize(1920, 1000, 1)));
check('fractional DPR 1.5 rounds to whole pixels', eq(backingSize(101, 201, 1.5), { width: 152, height: 302 }), JSON.stringify(backingSize(101, 201, 1.5)));
check('0-size parent floors at 1px', eq(backingSize(0, 0, 2), { width: 1, height: 1 }), JSON.stringify(backingSize(0, 0, 2)));
check('backing size is 4x pixels at DPR 2 (2x per side)', backingSize(844, 390, 2).width * backingSize(844, 390, 2).height === 844 * 390 * 4, backingSize(844, 390, 2).width * backingSize(844, 390, 2).height);

// --- GL scissor math the patch relies on ----------------------------------
// setScissor does: gl.scissor(x, drawingBufferHeight - y - height, w, h).
// The patch scales the rect by dpr BEFORE that, with drawingBufferHeight
// = physical H. Full-screen and partial rects must cover the whole
// physical buffer (or the right physical sub-rect).
const glScissor = (rect, dpr, dbh) => {
  const [x, y, w, h] = rect;
  return [x * dpr, dbh - y * dpr - h * dpr, w * dpr, h * dpr];
};
check(
  'full-screen scissor @2 covers the whole physical buffer',
  eq(glScissor([0, 0, 844, 390], 2, 780), [0, 0, 1688, 780]),
  JSON.stringify(glScissor([0, 0, 844, 390], 2, 780)),
);
check(
  'camera scissor portrait @2 covers the whole physical buffer',
  eq(glScissor([0, 0, 390, 844], 2, 1688), [0, 0, 780, 1688]),
  JSON.stringify(glScissor([0, 0, 390, 844], 2, 1688)),
);
check(
  'partial scissor rect scales + flips correctly @2',
  eq(glScissor([10, 20, 100, 50], 2, 780), [20, 640, 200, 100]),
  JSON.stringify(glScissor([10, 20, 100, 50], 2, 780)),
);
check(
  'DPR-1 scissor is identical to today (no-op)',
  eq(glScissor([10, 20, 100, 50], 1, 390), [10, 320, 100, 50]),
  JSON.stringify(glScissor([10, 20, 100, 50], 1, 390)),
);
// The camera transform for sf=0 UI (proven by check_anchor) is
// screen = zoom*(P - centre) + centre in CSS px. The HiDPI patch must not
// change it: with the projection still CSS, a HUD at screen (10,10) still
// renders at (10,10) CSS on a DPR-2 phone — only sharper.
const renderUi = (P, z, size) => z * (P - size / 2) + size / 2;
check(
  'HUD anchor math unchanged by HiDPI (CSS coords, zoom 0.75)',
  approx(renderUi((10 - 960) / 0.75 + 960, 0.75, 1920), 10),
  renderUi((10 - 960) / 0.75 + 960, 0.75, 1920),
);

// --- source wiring ---------------------------------------------------------
check('main.ts imports installDisplayScale from ./display', /import\s*\{\s*installDisplayScale\s*\}\s*from\s*['"]\.\/display['"]/.test(mainSrc), 'missing import');
check(
  'main.ts installs display scaling right after new Phaser.Game',
  /new Phaser\.Game\(config\);\s*\n(?:\/\/[^\n]*\n\s*)*installDisplayScale\(game\);/.test(mainSrc),
  'installDisplayScale(game) not called after game creation',
);
check(
  'game config has NO resolution key (it does not exist in Phaser 3.90)',
  !/resolution\s*:/.test(mainSrc),
  'resolution: found in main.ts — silently ignored by Phaser',
);
check('display.ts caps DPR at MAX_DPR = 2', /MAX_DPR\s*=\s*2/.test(displaySrc) && /Math\.min\(Math\.max\(raw, 1\), MAX_DPR\)/.test(displaySrc), 'cap formula missing');
check(
  'display.ts sets the canvas backing store to CSS x DPR',
  /canvas\.width\s*=\s*size\.width/.test(displaySrc) && /canvas\.height\s*=\s*size\.height/.test(displaySrc),
  'canvas.width/height assignment missing',
);
check(
  'display.ts keeps the CSS display size on the canvas style',
  /canvas\.style\.width\s*=/.test(displaySrc) && /canvas\.style\.height\s*=/.test(displaySrc),
  'canvas.style size missing',
);
check(
  'display.ts sets the GL viewport to the physical backing size',
  /gl\.viewport\(0,\s*0,\s*st\.backingWidth,\s*st\.backingHeight\)/.test(displaySrc),
  'physical gl.viewport missing',
);
check(
  'display.ts scales the scissor via pushScissor (not setScissor)',
  /renderer\.pushScissor\s*=/.test(displaySrc),
  'pushScissor patch missing',
);
check(
  'pushScissor patch only scales for the default framebuffer',
  /currentFramebuffer\s*===\s*null/.test(displaySrc),
  'currentFramebuffer guard missing',
);
check(
  'display.ts sets defaultScissor to the physical size',
  /defaultScissor\[2\]\s*=\s*size\.width/.test(displaySrc) && /defaultScissor\[3\]\s*=\s*size\.height/.test(displaySrc),
  'defaultScissor physical size missing',
);
check(
  'display.ts wraps resetViewport (refreshes drawingBufferHeight)',
  /renderer\.resetViewport\s*=/.test(displaySrc),
  'resetViewport wrapper missing',
);
check(
  'display.ts force re-applies the scissor after resize',
  /currentScissor\s*=\s*null/.test(displaySrc) && /pushScissor\(0,\s*0,\s*cssW,\s*cssH\)/.test(displaySrc),
  'forced scissor re-apply missing',
);
check(
  'display.ts re-applies on Scale RESIZE (window resize / rotation)',
  /game\.scale\.on\(['"]resize['"]/.test(displaySrc),
  'scale resize subscription missing',
);
check(
  'display.ts re-applies on WebGL context restore',
  /renderer\.on\(['"]restorewebgl['"]/.test(displaySrc),
  'restorewebgl subscription missing',
);
check(
  'display.ts installs on the game boot event when not yet booted',
  /game\.events\.once\(['"]boot['"]/.test(displaySrc),
  'boot-event install missing',
);
check(
  'display.ts does NOT call renderer.resize (that would set a physical projection)',
  !/renderer\.resize\(/.test(displayCode),
  'renderer.resize( found — wrong: projection would go physical',
);
check(
  'display.ts does NOT call setProjectionMatrix (projection stays CSS)',
  !/setProjectionMatrix/.test(displayCode),
  'setProjectionMatrix found — projection must stay CSS',
);
check(
  'display.ts does NOT change the game size (coordinate space untouched)',
  !/setGameSize/.test(displayCode) && !/scale\.resize\(/.test(displayCode),
  'setGameSize/scale.resize found — coordinate space must stay CSS',
);
check(
  'display.ts is a no-op for the Canvas renderer (no .gl)',
  /if\s*\(!r\.gl\)\s*return null/.test(displaySrc),
  'Canvas-renderer guard missing',
);
check(
  'display.ts documents the dead ends (resolution / zoom / renderer.resize)',
  /NO `resolution` config option/.test(displaySrc) && /IGNORED in RESIZE mode/.test(displaySrc),
  'rationale comment missing',
);

unlinkSync(out);
console.log(fail === 0 ? '\nALL DISPLAY CHECKS PASSED' : `\n${fail} DISPLAY CHECK(S) FAILED`);
process.exit(fail === 0 ? 0 : 1);
