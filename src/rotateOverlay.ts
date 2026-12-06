// portrait-fix — ONE clean full-screen "please rotate" prompt, shared
// by MapScene / CreationScene / MenuScene.
//
// In portrait the game shows this and NOTHING else: a near-opaque dim
// covering the whole screen plus a centred title + subtitle (layout
// from rotateOverlayLayout in src/ui.ts — pure, node-checked in
// scripts/check_portrait.mjs). The scenes hide their own UI separately
// (HUD / panels / creation columns); this overlay is only the prompt.
//
// Input: the dim is interactive, so with Phaser's default topOnly=true
// it swallows every tap in portrait — buttons/panels underneath (death
// screen, pause panel, creation buttons) can never be hit through it.
// When hidden (landscape) the dim is invisible, so Phaser's hit test
// skips it (inputCandidate checks willRender) and it blocks nothing.
// The scenes additionally gate their own keyboard/pointer handlers on
// portrait; this overlay is only the visual prompt + tap shield.
//
// Positioning follows the touch-overlay pattern: objects are
// scrollFactor(0) and the caller passes toUi (screen -> UI-world,
// MapScene.screenToUiPoint — the camera zoom shifts scrollFactor(0)
// objects about the viewport centre) plus inv = 1/zoom, so the dim
// covers exactly the viewport and the text renders at its intended
// screen size at any zoom. Menu/Creation run at zoom 1 (toUi =
// identity, inv = 1).

import Phaser from 'phaser';
import {
  ROTATE_SUB,
  ROTATE_TITLE,
  UI_FONT,
  type RotateOverlayLayout,
} from './ui';

export class RotateOverlay {
  private dim: Phaser.GameObjects.Rectangle;
  private title: Phaser.GameObjects.Text;
  private sub: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, depth: number) {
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
    this.setVisible(false);
  }

  private setVisible(v: boolean): void {
    this.dim.setVisible(v);
    this.title.setVisible(v);
    this.sub.setVisible(v);
  }

  /** Re-position for the current screen size. Call on resize and on
   *  every HUD refresh (cheap, idempotent) so a rotation can never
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
}
