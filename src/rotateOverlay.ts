// portrait-fix — ONE clean full-screen "please rotate" prompt, shared
// by CreationScene / MenuScene (block mode), plus a small dismissible
// hint banner for MapScene (hint mode, fix-touch-portrait).
//
// BLOCK mode (Creation/Menu): in portrait the game shows this and
// NOTHING else: a near-opaque dim covering the whole screen plus a
// centred title + subtitle (layout from rotateOverlayLayout in src/ui.ts
// — pure, node-checked in scripts/check_portrait.mjs). The scenes hide
// their own UI separately (HUD / panels / creation columns); this
// overlay is only the prompt. The dim is interactive, so with Phaser's
// default topOnly=true it swallows every tap in portrait —
// buttons/panels underneath (death screen, pause panel, creation
// buttons) can never be hit through it. When hidden (landscape) the dim
// is invisible, so Phaser's hit test skips it (inputCandidate checks
// willRender) and it blocks nothing.
//
// HINT mode (MapScene): portrait is PLAYABLE now (joystick nổi + layout
// xếp chồng — xem src/touch.ts), so the full-screen prompt is gone.
// Instead a small banner sits at the top edge ("Xoay ngang để chơi tốt
// hơn") with a ✕ button to dismiss it. There is NO dim and NOTHING is
// interactive except the ✕ itself, so taps/drags/pinch pass straight
// through to the game. Dismissing hides the banner until the next time
// the phone enters portrait (leaving portrait resets the dismissal).
//
// Positioning follows the touch-overlay pattern: objects are
// scrollFactor(0) and the caller passes toUi (screen -> UI-world,
// MapScene.screenToUiPoint — the camera zoom shifts scrollFactor(0)
// objects about the viewport centre) plus inv = 1/zoom, so the banner
// covers exactly its screen rect and the text renders at its intended
// screen size at any zoom. Menu/Creation run at zoom 1 (toUi =
// identity, inv = 1).

import Phaser from 'phaser';
import {
  ROTATE_HINT,
  ROTATE_SUB,
  ROTATE_TITLE,
  UI_FONT,
  type RotateHintLayout,
  type RotateOverlayLayout,
} from './ui';

/** 'block' = prompt chặn toàn màn hình (Creation/Menu); 'hint' = banner
 *  nhỏ không chặn (MapScene — màn dọc chơi được). */
export type RotateMode = 'block' | 'hint';

export class RotateOverlay {
  private mode: RotateMode;
  private dim: Phaser.GameObjects.Rectangle;
  private title: Phaser.GameObjects.Text;
  private sub: Phaser.GameObjects.Text;
  /** Hint mode: banner gợi ý + nút ✕ tắt (chỉ tạo/xài ở hint mode). */
  private hintBg: Phaser.GameObjects.Rectangle | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private hintClose: Phaser.GameObjects.Text | null = null;
  /** Hint đã bị tắt trong lần vào portrait này chưa (reset khi rời portrait). */
  private hintDismissed = false;

  constructor(scene: Phaser.Scene, depth: number, mode: RotateMode = 'block') {
    this.mode = mode;
    this.dim = scene.add
      .rectangle(0, 0, 10, 10, 0x101410, 0.95)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(depth)
      .setInteractive({ useHandCursor: false });
    this.title = scene.add
      .text(0, 0, ROTATE_TITLE, {
        fontFamily: UI_FONT,
        fontSize: '18px',
        color: '#ffd75e',
        backgroundColor: 'rgba(8,10,8,0.85)',
        padding: { x: 14, y: 8 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(depth);
    this.sub = scene.add
      .text(0, 0, ROTATE_SUB, {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: '#e8e8e8',
        backgroundColor: 'rgba(8,10,8,0.85)',
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(depth);
    if (mode === 'hint') {
      // Hint mode: dim KHÔNG bao giờ hiện và KHÔNG interactive — nó
      // chỉ là object thừa của block mode; tắt input của nó để tap
      // không bao giờ bị nuốt (inputCandidate cũng bỏ qua object ẩn).
      this.dim.disableInteractive();
      this.hintBg = scene.add
        .rectangle(0, 0, 10, 10, 0x101410, 0.85)
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(depth);
      this.hintText = scene.add
        .text(0, 0, ROTATE_HINT, {
          fontFamily: UI_FONT,
          fontSize: '13px',
          color: '#ffe8b8',
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(depth);
      this.hintClose = scene.add
        .text(0, 0, '✕', {
          fontFamily: UI_FONT,
          fontSize: '14px',
          color: '#e8e8e8',
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(depth)
        .setInteractive({ useHandCursor: true });
      // Bấm ✕ chỉ tắt banner — KHÔNG nuốt tap vào game (scene vẫn
      // nhận pointerdown của nó; đó chỉ là 1 tap ở mép trên, tap-đánh
      // cho touch đã bỏ nên không gây hại gì).
      this.hintClose.on('pointerdown', () => {
        this.hintDismissed = true;
        this.setHintVisible(false);
      });
    }
    this.setVisible(false);
  }

  private setVisible(v: boolean): void {
    this.dim.setVisible(v);
    this.title.setVisible(v);
    this.sub.setVisible(v);
    if (this.mode === 'hint' && !v) this.setHintVisible(false);
  }

  private setHintVisible(v: boolean): void {
    this.hintBg?.setVisible(v);
    this.hintText?.setVisible(v);
    this.hintClose?.setVisible(v);
  }

  /** Block mode: re-position for the current screen size. Call on resize
   *  and on every HUD refresh (cheap, idempotent) so a rotation can never
   *  leave a stale prompt behind. */
  update(
    L: RotateOverlayLayout,
    toUi: (sx: number, sy: number) => { x: number; y: number },
    inv: number,
  ): void {
    const vis = L.visible;
    this.setVisible(vis);
    if (!vis) return;
    const tl = toUi(L.dim.x, L.dim.y);
    this.dim.setPosition(tl.x, tl.y).setSize(L.dim.w * inv, L.dim.h * inv);
    const t = toUi(L.title.cx, L.title.cy);
    this.title.setPosition(t.x, t.y).setFontSize(Math.max(10, Math.round(L.title.fontPx * inv)));
    const s = toUi(L.sub.cx, L.sub.cy);
    this.sub.setPosition(s.x, s.y).setFontSize(Math.max(10, Math.round(L.sub.fontPx * inv)));
  }

  /** Hint mode: show/hide the small top banner. Rời portrait thì reset
   *  việc tắt banner, để lần vào portrait sau gợi ý lại hiện (mỗi lần
   *  xoay dọc chỉ cần tắt 1 lần). Gọi mỗi frame như update() của block
   *  mode — rẻ và idempotent. */
  updateHint(
    L: RotateHintLayout,
    toUi: (sx: number, sy: number) => { x: number; y: number },
    inv: number,
  ): void {
    if (this.mode !== 'hint') return;
    if (!L.visible) {
      this.hintDismissed = false;
      this.setHintVisible(false);
      return;
    }
    const vis = !this.hintDismissed;
    this.setHintVisible(vis);
    if (!vis) return;
    const b = toUi(L.banner.cx, L.banner.cy);
    this.hintBg?.setPosition(b.x, b.y).setSize(L.banner.w * inv, L.banner.h * inv);
    // Chữ lệch trái nửa dải nút ✕ (8px khe + 26px nút = 34px, nửa là
    // 17px) để chữ không chạy đè lên ✕ khi banner vừa khít chữ.
    this.hintText?.setPosition(b.x - 17 * inv, b.y).setFontSize(Math.max(10, Math.round(L.banner.fontPx * inv)));
    const c = toUi(L.close.cx, L.close.cy);
    this.hintClose?.setPosition(c.x, c.y).setFontSize(Math.max(10, Math.round(14 * inv)));
  }
}
