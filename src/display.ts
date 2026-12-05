// HiDPI display scaling for Phaser 3.90 (WebGL, Scale RESIZE mode).
//
// THE PROBLEM
// -----------
// The user asked whether the game displays at the screen's real
// resolution. It does NOT: on a phone with devicePixelRatio 2-3 the canvas
// backing store is exactly the CSS pixel size, and the browser upscales it
// ~2-3x, so everything (especially UI text) looks soft/blurry.
//
// Why: ScaleManager.updateScale() in RESIZE mode sets
//   displaySize = parentSize, gameSize = baseSize = displaySize (CSS px)
//   and canvas.width = styleWidth (CSS px)
// (node_modules/phaser/src/scale/ScaleManager.js, RESIZE branch). The
// Scale Manager `zoom` value is IGNORED in RESIZE mode (it is only used in
// NONE mode, where it magnifies the CSS *display* size, not the backing
// store). And there is NO `resolution` config option in Phaser 3.90 —
// Config.js has no such key, so adding `resolution: 2` to the game config
// would be silently ignored. (Both dead ends were verified in source.)
//
// THE MECHANISM (decoupled projection)
// ------------------------------------
// Keep `renderer.width/height` at the CSS size, so the projection matrix
// stays `ortho(0, cssW, cssH, 0)` and EVERY game coordinate stays in CSS
// pixels, unchanged: camera viewport + zoom, `screenToUiPoint` HUD anchors,
// panel centring, touch overlay layout, pointer input coordinates
// (Camera.getWorldPoint inverts the camera matrix only — it never sees the
// renderer size). Only the *drawing buffer* becomes physical:
//
//   1. canvas.width  = round(cssW * dpr), canvas.height = round(cssH * dpr)
//      canvas.style.width/height stay cssW/cssH px (CSS display size).
//   2. gl.viewport(0, 0, W, H) — NDC maps across the whole physical buffer.
//      (WebGLRenderer.resize() ties viewport AND projection to the same
//      size, so it cannot do this; see "why not" below.)
//   3. Scissor rects are in renderer (CSS) units, so they must be scaled
//      by dpr when applied to the physical buffer:
//        - `renderer.pushScissor` is wrapped: it scales (x, y, w, h) by dpr
//          when rendering to the default framebuffer
//          (`currentFramebuffer === null`). The scaled rect is what gets
//          stored in `currentScissor`, so the unpatched `setScissor` /
//          `popScissor` / `resetScissor` paths all stay consistent.
//        - `renderer.defaultScissor` is set to [0, 0, W, H] (physical),
//          because WebGLRenderer.preRender copies that reference into
//          `currentScissor` every frame — leaving it CSS-sized would make
//          setScissor think the scissor changed every frame and flush.
//        - `renderer.resetViewport` is wrapped: the original refreshes the
//          cached `drawingBufferHeight` (physical H after the canvas
//          resize) and sets the CSS viewport; the wrapper then re-applies
//          the physical viewport. This also covers the DynamicTexture
//          endCapture path, which calls resetViewport()/resetScissor().
//        - After each resize, the scissor is force re-applied
//          (`currentScissor = null`, then pushScissor(0, 0, cssW, cssH)),
//          because WebGLRenderer.resize() — called by the Scale Manager's
//          onResize before our handler — sets a CSS-sized GL scissor
//          directly. (preRender clears the scissor stack every frame, so
//          the extra push here is harmless.)
//
// WHY NOT THE ALTERNATIVES
// ------------------------
// - `renderer.resize(W, H)` (physical): sets the projection to
//   ortho(0, W, H, 0) AND the viewport to (0, 0, W, H). The camera matrix
//   outputs CSS pixels, so the game would render into (and be scissor-
//   clipped to) the top-left 1/dpr of the canvas. Fixing that needs
//   camera zoom x dpr + a physical camera viewport, which changes the
//   coordinate space (pointer input, screenToUiPoint, scale.width/height
//   meaning) — out of scope by the task's constraint.
// - Switching scale mode RESIZE -> NONE with a physical gameSize and
//   scale zoom 1/dpr: the same coordinate-space change (every UI size
//   would be in physical pixels).
// - `resolution` config / Scale Manager `zoom`: do not exist / are ignored
//   in RESIZE mode (see above).
//
// BOUNDARIES (read before extending this module)
// ----------------------------------------------
// - Canvas renderer fallback: this module is a no-op when the game runs on
//   the Canvas renderer (no .gl) — same rendering as today, no regression.
//   WebGL is what every modern phone/desktop uses (config is Phaser.AUTO).
// - Offscreen render targets (RenderTexture / DynamicTexture / PostFX /
//   renderer.snapshot): the game uses NONE of them (verified by grep).
//   pushScissor is only scaled for the default framebuffer; if the game
//   ever binds a framebuffer, setFramebuffer's own pushScissor /
//   drawingBufferHeight handling assumes renderer units and would need a
//   matching patch here.
// - A DPR change with NO window resize (e.g. dragging a desktop window
//   between monitors) does not fire a Scale RESIZE event, so it is picked
//   up on the next resize. On phones the DPR is fixed per device.
// - `game.scene.customViewports` is not used (default false); preRender's
//   custom-viewport scissor branch would need the same treatment if it
//   ever were.
//
// Pure module: no Phaser runtime import (only `import type`), so the node
// self-check can bundle it via scripts/check-entry.ts. Run:
//   node scripts/check_display.mjs
import type Phaser from 'phaser';

/** Cap for the effective device pixel ratio. DPR 3 would be 9x the pixels
 *  — too much fill-rate for a full-screen WebGL map on a phone GPU. */
export const MAX_DPR = 2;

/** Effective DPR for a window-like object: clamped to [1, MAX_DPR].
 *  Missing window / missing / non-finite / <= 0 devicePixelRatio -> 1
 *  (never render below CSS size). */
export function getEffectiveDpr(
  win?: { devicePixelRatio?: number } | null,
): number {
  const raw = win?.devicePixelRatio;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 1;
  return Math.min(Math.max(raw, 1), MAX_DPR);
}

/** Canvas backing-store size for a CSS size at a given DPR.
 *  Rounded to whole pixels (canvas.width/height are integers) and floored
 *  at 1px so a degenerate 0-size parent never yields a 0-size viewport. */
export function backingSize(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
): { width: number; height: number } {
  return {
    width: Math.max(1, Math.round(cssWidth * dpr)),
    height: Math.max(1, Math.round(cssHeight * dpr)),
  };
}

/** Minimal structural view of the WebGL renderer surface this module
 *  touches (the real renderer type is Phaser's WebGLRenderer). */
interface WebGLRendererLike {
  gl: WebGLRenderingContext;
  width: number;
  height: number;
  drawingBufferHeight: number;
  defaultScissor: number[];
  currentScissor: number[] | null;
  currentFramebuffer: unknown;
  resetViewport(): void;
  pushScissor(
    x: number,
    y: number,
    width: number,
    height: number,
    drawingBufferHeight?: number,
  ): number[];
  on(event: string, fn: () => void): void;
  [key: string]: unknown;
}

const INSTALLED_FLAG = '__hidpiDisplayInstalled';

/** Latest applied backing state per renderer (read by the patched
 *  pushScissor / resetViewport wrappers). */
const stateByRenderer = new WeakMap<
  object,
  { dpr: number; backingWidth: number; backingHeight: number }
>();

function toWebGLRenderer(renderer: unknown): WebGLRendererLike | null {
  if (!renderer || typeof renderer !== 'object') return null;
  const r = renderer as WebGLRendererLike;
  // The Canvas renderer has no .gl — HiDPI stays off for it (same as today).
  if (!r.gl) return null;
  return r;
}

/** Wrap the two renderer methods that must know about the physical
 *  backing store. Idempotent per renderer (guarded by INSTALLED_FLAG). */
function patchRenderer(renderer: WebGLRendererLike): void {
  const origPushScissor = renderer.pushScissor.bind(renderer);
  renderer.pushScissor = (x, y, w, h, dbh) => {
    const st = stateByRenderer.get(renderer);
    // Only the main canvas is HiDPI-scaled. Offscreen render targets
    // keep their own pixel size, so their scissor rects must NOT scale.
    // (The game binds no framebuffers; see the module header.)
    if (st && renderer.currentFramebuffer === null) {
      return origPushScissor(x * st.dpr, y * st.dpr, w * st.dpr, h * st.dpr, dbh);
    }
    return origPushScissor(x, y, w, h, dbh);
  };

  const origResetViewport = renderer.resetViewport.bind(renderer);
  renderer.resetViewport = () => {
    // Refreshes the cached drawingBufferHeight (now physical) and sets
    // the CSS viewport — then we re-apply the physical one.
    origResetViewport();
    const st = stateByRenderer.get(renderer);
    if (st) renderer.gl.viewport(0, 0, st.backingWidth, st.backingHeight);
  };
}

export interface DisplayScaleResult {
  applied: boolean;
  dpr: number;
  cssWidth: number;
  cssHeight: number;
  backingWidth: number;
  backingHeight: number;
}

/** Apply the HiDPI backing store for the game's current CSS size.
 *  Safe to call repeatedly (canvas assignments are guarded so an
 *  unchanged size never clears the drawing buffer). No-op on DPR-1
 *  desktops (backing size == CSS size) and on the Canvas renderer. */
export function applyDisplayScale(game: Phaser.Game): DisplayScaleResult {
  const cssW = Math.floor(game.scale.gameSize.width);
  const cssH = Math.floor(game.scale.gameSize.height);
  const dpr = getEffectiveDpr(
    typeof window !== 'undefined' ? window : undefined,
  );
  const size = backingSize(cssW, cssH, dpr);
  const result: DisplayScaleResult = {
    applied: false,
    dpr,
    cssWidth: cssW,
    cssHeight: cssH,
    backingWidth: size.width,
    backingHeight: size.height,
  };
  if (cssW <= 0 || cssH <= 0) return result; // degenerate (hidden tab)
  const renderer = toWebGLRenderer(game.renderer);
  if (!renderer) return result; // Canvas fallback: no-op
  const canvas = game.canvas;
  if (!canvas) return result;

  if (canvas.width !== size.width) canvas.width = size.width;
  if (canvas.height !== size.height) canvas.height = size.height;
  const styleW = `${cssW}px`;
  const styleH = `${cssH}px`;
  if (canvas.style.width !== styleW) canvas.style.width = styleW;
  if (canvas.style.height !== styleH) canvas.style.height = styleH;

  stateByRenderer.set(renderer, {
    dpr,
    backingWidth: size.width,
    backingHeight: size.height,
  });

  // Default scissor in physical px (preRender copies this reference into
  // currentScissor every frame — it must match the scaled rects).
  renderer.defaultScissor[0] = 0;
  renderer.defaultScissor[1] = 0;
  renderer.defaultScissor[2] = size.width;
  renderer.defaultScissor[3] = size.height;

  // Patched wrapper: refreshes drawingBufferHeight + physical viewport.
  renderer.resetViewport();

  // Force the scissor to be re-applied in physical px: resize() set a
  // CSS-sized GL scissor directly before this handler ran, and setScissor
  // would otherwise skip the GL call as "unchanged".
  (renderer as unknown as { currentScissor: number[] | null }).currentScissor =
    null;
  renderer.pushScissor(0, 0, cssW, cssH);

  result.applied = true;
  return result;
}

/** Install HiDPI display scaling on a game: patch the renderer once,
 *  apply immediately, and re-apply on every Scale Manager resize (window
 *  resize / orientation change) and on WebGL context restore (the
 *  renderer re-runs resize() with CSS sizes there).
 *  Safe to call before boot: Game.boot() is deferred to DOMContentLoaded,
 *  and module scripts run while readyState is 'interactive', so in
 *  practice the game is already booted here — but if it is not, install
 *  on the 'boot' event instead (Phaser.Core.Events.BOOT === 'boot'). */
export function installDisplayScale(game: Phaser.Game): {
  installed: boolean;
  dpr: number;
} {
  const dpr = getEffectiveDpr(
    typeof window !== 'undefined' ? window : undefined,
  );
  if (!game.isBooted) {
    game.events.once('boot', () => {
      installDisplayScale(game);
    });
    return { installed: false, dpr };
  }
  const renderer = toWebGLRenderer(game.renderer);
  if (!renderer) return { installed: false, dpr }; // Canvas fallback
  const flag = renderer as unknown as Record<string, unknown>;
  if (!flag[INSTALLED_FLAG]) {
    flag[INSTALLED_FLAG] = true;
    patchRenderer(renderer);
    // Scale RESIZE fires after the renderer's own onResize (subscribed at
    // renderer boot), so the CSS sizes it sets are already in place when
    // we re-apply the physical backing store.
    game.scale.on('resize', () => {
      applyDisplayScale(game);
    });
    // Context restore re-runs renderer.resize() with CSS sizes.
    renderer.on('restorewebgl', () => {
      applyDisplayScale(game);
    });
  }
  applyDisplayScale(game);
  return { installed: true, dpr };
}
