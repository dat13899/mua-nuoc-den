// Shared UI constants — every screen (menu / creation / HUD / panels).
// The game WORLD stays pixel art; all UI TEXT uses a clean system
// sans-serif stack so Vietnamese tone marks sit ON the letters.
// The old monospace stack (Phaser's Courier default) rendered the
// marks detached / floating above the letters, which was slow to read
// and easy to misread — and it is also wider, so long lines overflowed
// their panels. Minimum readable size at the 1396x881 target is 14px.
export const UI_FONT = "'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

/** Smallest readable UI font size (px) at the 1396x881 target. */
export const UI_MIN_FONT_PX = 14;

/** Top-left HUD: font size, backing (near-opaque so the map can't bleed through). */
export const HUD_FONT_PX = 15;
export const HUD_BG = 'rgba(8,10,8,0.92)';
export const HUD_X = 10;
export const HUD_Y = 10;

/** Bottom hint bar (controls) — same backing as the HUD. */
export const HINT_FONT_PX = 14;
export const HINT_BG = 'rgba(8,10,8,0.92)';

/** Top-right survival stats panel: wide enough that no line can clip. */
export const STATS_PANEL_W = 360;
export const STATS_BAR_W = 200;
export const STATS_BAR_H = 16;
export const STATS_ROW_H = 26;
export const STATS_FONT_PX = 14;

/** Skills panel [K]: wide, with a wrapped description column. */
export const SKILLS_PANEL_W = 780;
export const SKILLS_ROW_H = 30;
export const SKILLS_FONT_PX = 14;
export const SKILLS_BAR_W = 140;
export const SKILLS_BAR_H = 14;

/** Inventory [I] / health [H] panels. */
export const INV_PANEL_W = 720;
export const HEALTH_PANEL_W = 720;
export const PANEL_ROW_H = 26;

/**
 * eye-fix3: fit a panel into the screen (portrait fallback). The game is
 * landscape-first, but a panel opened in portrait must still be closable:
 * its "Đóng" button sits at the panel's top-right, so a panel wider than
 * the screen puts the button off-screen. Returns the scale (1 in
 * landscape / on wide screens) plus the centred on-screen rect. The
 * caller sets the container's scale to `fit` and stores `rect` for
 * pointerOnPanel. Scaling keeps the panel's layout intact (columns,
 * rows, buttons) — only the text gets smaller in portrait.
 */
export function fitPanelRect(
  screenW: number, screenH: number, panelW: number, panelH: number,
): { fit: number; x: number; y: number; w: number; h: number } {
  const fit = Math.min(1, (screenW - 16) / panelW, (screenH - 16) / panelH);
  const w = panelW * fit;
  const h = panelH * fit;
  return { fit, x: Math.round((screenW - w) / 2), y: Math.round((screenH - h) / 2), w, h };
}

/** Default world zoom — the player (~27 world px tall) must read clearly. */
export const DEFAULT_ZOOM = 0.75;
/** Hero scale for the code-drawn ninja (1 = to world scale). */
export const PLAYER_DRAW_SCALE = 1.3;
