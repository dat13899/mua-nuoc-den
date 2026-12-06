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

/** Ước lượng chiều rộng chữ (px màn hình) — để kiểm tra nhãn có vừa
 *  nút/khung không mà không cần đo thật trên canvas. Hệ số bảo thủ
 *  (chữ hoa 0,74em, chữ thường/chữ số 0,58em, khoảng trắng 0,30em); đã
 *  đối chiếu với lỗi thật: 'Sức khỏe' ở 12px ước lượng 58,1px (nhãn
 *  dính nhau khi ô chỉ 52px), 'TƯƠNG TÁC' 74,6px trong vòng tròn 64px.
 *  (Moved here from src/touch.ts — the rotate-prompt layout below
 *  needs it too, and touch.ts already imports from this file.) */
export function estimateTextWidth(text: string, fontPx: number): number {
  let em = 0;
  for (const ch of text) {
    em += ch === ' ' ? 0.30 : /[A-ZÀ-ỸĐ]/.test(ch) ? 0.74 : 0.58;
  }
  return em * fontPx;
}

// ---------------------------------------------------------------------------
// Portrait = "please rotate" state (portrait-fix)
// ---------------------------------------------------------------------------
// The game is landscape-first. In portrait (height > width) the HUD
// (long un-wrapped lines), the 360px stats panel, the hint bar and the
// 3-column creation screen all overflow / overlap: at 390px the HUD's
// weather line alone is ~600px wide and the stats panel (x 20..380)
// sits on top of it, and the creation screen's swatch row
// (4 x 84px from x=260) runs off the right edge. Portrait is therefore
// NOT a playable layout — it is one clean full-screen rotate prompt,
// with everything else hidden. Landscape is untouched.

/** True when the screen is portrait (height > width). Square counts as landscape. */
export function isPortrait(W: number, H: number): boolean {
  return H > W;
}

/** Rotate-prompt title (one line) and subtitle. */
export const ROTATE_TITLE = 'Xoay ngang điện thoại để chơi';
export const ROTATE_SUB = 'Xoay điện thoại sang ngang để tiếp tục';

export interface RotateOverlayLayout {
  /** False in landscape — the prompt is hidden, nothing else changes. */
  visible: boolean;
  /** Full-screen dim (screen px, origin top-left). */
  dim: { x: number; y: number; w: number; h: number };
  /** Title rect (centred; w/h include the text padding). */
  title: { cx: number; cy: number; w: number; h: number; fontPx: number };
  /** Subtitle rect (centred, below the title). */
  sub: { cx: number; cy: number; w: number; h: number; fontPx: number };
}

/**
 * Pure layout of the portrait rotate prompt. The title uses the
 * largest font (20px down to 14px, the readability floor) whose
 * rendered width (text + 28px padding) fits the screen with 16px
 * margin on each side; the title + subtitle block is centred
 * vertically. In landscape the layout is invisible (visible=false)
 * and the caller must change nothing else.
 */
export function rotateOverlayLayout(W: number, H: number): RotateOverlayLayout {
  const visible = isPortrait(W, H);
  let fontPx = 20;
  while (fontPx > UI_MIN_FONT_PX && estimateTextWidth(ROTATE_TITLE, fontPx) + 28 > W - 32) fontPx -= 0.5;
  const titleW = Math.ceil(estimateTextWidth(ROTATE_TITLE, fontPx)) + 28;
  const titleH = Math.ceil(fontPx * 1.5) + 16;
  const subFontPx = 14;
  const subW = Math.ceil(estimateTextWidth(ROTATE_SUB, subFontPx)) + 24;
  const subH = Math.ceil(subFontPx * 1.5) + 12;
  const gap = 14;
  const blockH = titleH + gap + subH;
  const top = Math.round((H - blockH) / 2);
  return {
    visible,
    dim: { x: 0, y: 0, w: W, h: H },
    title: { cx: W / 2, cy: top + titleH / 2, w: titleW, h: titleH, fontPx },
    sub: { cx: W / 2, cy: top + titleH + gap + subH / 2, w: subW, h: subH, fontPx: subFontPx },
  };
}
