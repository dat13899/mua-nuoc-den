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

/** Default world zoom — the player (~27 world px tall) must read clearly. */
export const DEFAULT_ZOOM = 0.75;
/** Hero scale for the code-drawn ninja (1 = to world scale). */
export const PLAYER_DRAW_SCALE = 1.3;
