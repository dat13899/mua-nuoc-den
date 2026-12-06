// GĐ7 — Character creation screen (kiểu Project Zomboid).
// Shown before every new character: pick an occupation, balance
// positive/negative traits (Zomboid point system — the total must be
// >= 0 to start), pick shirt / headband colours, then start.
// The choice is stored in the game registry ('character'); MapScene
// reads it in create() and rebuilds the run from it. Death -> "Chơi
// lại" restarts with the SAME character (registry persists across
// scene.restart); "Nhân vật mới" comes back here.

import Phaser from 'phaser';
import { UI_FONT, isPortrait, rotateOverlayLayout } from '../ui';
import { RotateOverlay } from '../rotateOverlay';
// PIXELLAB FIX: the creation preview shows the sprite (south idle,
// breathing) instead of the code-drawn ninja — the old graphics
// preview stays behind USE_PIXELLAB_NINJA for rollback.
import {
  NINJA_ORIGIN_X,
  NINJA_ORIGIN_Y,
  NINJA_SHEETS,
  USE_PIXELLAB_NINJA,
  ninjaFrameCol,
  ninjaFrameIndex,
} from '../ninjapix';
import {
  ACCENT_COLORS,
  OCCUPATIONS,
  SHIRT_COLORS,
  SKILL_NAME,
  TRAITS,
  defaultCharacter,
  pointsOf,
  randomCharacter,
  toggleTrait,
  traitsValid,
  traitById,
  type CharacterChoice,
  type Occupation,
  type Trait,
} from '../skills';

export class CreationScene extends Phaser.Scene {
  private occIdx = 2; // carpenter (good all-rounder)
  private traitIds: string[] = [];
  private shirtIdx = 0;
  private accentIdx = 0;
  private ui: Phaser.GameObjects.Container | null = null;
  // portrait-fix: the rotate prompt (depth 100, above the ui container).
  private rotateOverlay: RotateOverlay | null = null;
  // PIXELLAB FIX: the preview sprite (south idle) + its breath clock.
  // Rebuilt by buildUi() on every selection change, so update() must
  // read the field, never a stale local.
  private previewSprite: Phaser.GameObjects.Image | null = null;
  private previewIdleT = 0;

  constructor() {
    super({ key: 'CreationScene' });
  }

  preload(): void {
    // PIXELLAB FIX: the preview needs the idle sheet (same key/url as
    // MapScene — Phaser dedupes by key if it is already loaded).
    if (USE_PIXELLAB_NINJA) {
      this.load.spritesheet(NINJA_SHEETS.idle.key, NINJA_SHEETS.idle.url, {
        frameWidth: 64,
        frameHeight: 64,
      });
    }
  }

  update(_time: number, delta: number): void {
    // PIXELLAB FIX: breathe the preview sprite (same 200ms/frame idle
    // as in-game); the code-drawn preview is static.
    if (this.previewSprite) {
      this.previewIdleT += delta / 1000;
      this.previewSprite.setFrame(
        ninjaFrameIndex('idle', 2, ninjaFrameCol('idle', 0, this.previewIdleT)),
      );
    }
  }

  create(): void {
    // restore a previous choice when coming back from a death
    // (registry keeps the last character), else the default
    const prev = this.registry.get('character') as CharacterChoice | undefined;
    if (prev) {
      this.occIdx = Math.max(0, OCCUPATIONS.findIndex((o) => o.id === prev.occupationId));
      this.traitIds = [...prev.traitIds];
      this.shirtIdx = Math.max(0, SHIRT_COLORS.findIndex((s) => s.color === prev.shirtColor));
      this.accentIdx = Math.max(0, ACCENT_COLORS.findIndex((s) => s.color === prev.accentColor));
    } else {
      const d = defaultCharacter();
      this.occIdx = OCCUPATIONS.findIndex((o) => o.id === d.occupationId);
      this.traitIds = [...d.traitIds];
      this.shirtIdx = 0;
      this.accentIdx = 0;
    }
    this.buildUi();
    // portrait-fix: the rotate prompt lives outside `ui` (buildUi
    // destroys + recreates `ui`, the overlay must survive that).
    this.rotateOverlay = new RotateOverlay(this, 100);
    this.applyRotateState();
    const kb = this.input.keyboard;
    if (kb) {
      // portrait-fix: Enter/R do nothing in portrait — the prompt
      // says rotate first; starting in portrait would only land on
      // MapScene's own rotate prompt.
      kb.on('keydown-ENTER', () => {
        if (!isPortrait(this.scale.width, this.scale.height)) this.startGame();
      });
      kb.on('keydown-R', () => {
        if (!isPortrait(this.scale.width, this.scale.height)) this.randomize();
      });
    }
    const onResize = (): void => this.buildUi();
    this.scale.on('resize', onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', onResize);
    });
  }

  private get points(): number {
    return pointsOf(this.traitIds);
  }

  private get canStart(): boolean {
    return traitsValid(this.traitIds);
  }

  private randomize(): void {
    const c = randomCharacter(Math.random);
    this.occIdx = Math.max(0, OCCUPATIONS.findIndex((o) => o.id === c.occupationId));
    this.traitIds = [...c.traitIds];
    this.shirtIdx = Math.max(0, SHIRT_COLORS.findIndex((s) => s.color === c.shirtColor));
    this.accentIdx = Math.max(0, ACCENT_COLORS.findIndex((s) => s.color === c.accentColor));
    this.buildUi();
  }

  private startGame(): void {
    if (!this.canStart) return;
    const choice: CharacterChoice = {
      occupationId: OCCUPATIONS[this.occIdx].id,
      traitIds: [...this.traitIds],
      shirtColor: SHIRT_COLORS[this.shirtIdx].color,
      accentColor: ACCENT_COLORS[this.accentIdx].color,
    };
    this.registry.set('character', choice);
    this.scene.start('MapScene');
  }

  /** portrait-fix: in portrait the 3-column layout (100px columns at
   *  390px, swatch row + buttons off the right edge) is replaced by
   *  ONE centred rotate prompt — the whole creation UI is hidden
   *  (hiding the container also blocks its buttons: Phaser skips
   *  invisible objects in hitTest). Rotating back shows the UI exactly
   *  as it was; no rebuild needed. Called at the end of buildUi()
   *  (which runs on every resize) and after creating the overlay. */
  private applyRotateState(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const portrait = isPortrait(W, H);
    this.ui?.setVisible(!portrait);
    this.rotateOverlay?.update(rotateOverlayLayout(W, H), (x, y) => ({ x, y }), 1);
  }

  /** (Re)build the whole creation UI (destroy + recreate, like the panels). */
  private buildUi(): void {
    if (this.ui) this.ui.destroy();
    const W = this.scale.width;
    const H = this.scale.height;
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(10);
    this.ui = c;
    const mkText = (
      x: number,
      y: number,
      text: string,
      style: { fontSize?: string; color?: string; backgroundColor?: string; wordWrap?: { width: number } },
    ): Phaser.GameObjects.Text =>
      this.add
        .text(x, y, text, {
          fontFamily: UI_FONT,
          fontSize: style.fontSize ?? '14px',
          color: style.color ?? '#ffffff',
          backgroundColor: style.backgroundColor,
          wordWrap: style.wordWrap,
          padding: { x: 6, y: 3 },
        })
        .setScrollFactor(0);
    const mkBtn = (
      x: number,
      y: number,
      label: string,
      cb: () => void,
      enabled: boolean,
    ): Phaser.GameObjects.Text => {
      const b = mkText(x, y, label, {
        fontSize: '16px',
        backgroundColor: enabled ? '#4a6a8a' : '#555555',
        color: enabled ? '#ffffff' : '#aaaaaa',
      });
      b.setInteractive({ useHandCursor: true });
      b.on('pointerdown', cb);
      c.add(b);
      return b;
    };

    // background
    c.add(this.add.rectangle(0, 0, W, H, 0x1a1d18, 1).setOrigin(0, 0));
    c.add(mkText(30, 18, 'TẠO NHÂN VẬT — Ngày tận thế ở Hà Nội', { fontSize: '24px', color: '#ffd75e' }));
    c.add(
      mkText(30, 52, 'Chọn nghề, cân bằng đặc điểm (điểm phải >= 0 mới bắt đầu được), rồi ra đường sống sót.', {
        fontSize: '14px',
        color: '#cccccc',
      }),
    );

    const colW = Math.floor((W - 90) / 3);
    const colX = [30, 30 + colW + 15, 30 + 2 * (colW + 15)];
    const topY = 96;

    // --- left: occupations -------------------------------------------------
    c.add(mkText(colX[0], topY, 'NGHỀ NGHIỆP', { fontSize: '16px', color: '#9ac8e0' }));
    let y = topY + 30;
    const ROW_H = 58; // UI polish: was 52 — the 14px description wraps to 2 lines
    OCCUPATIONS.forEach((o: Occupation, idx: number) => {
      if (idx === this.occIdx) {
        c.add(this.add.rectangle(colX[0] - 6, y - 4, colW + 12, ROW_H, 0x3a5a7a, 0.9).setOrigin(0, 0));
      }
      const skills = Object.entries(o.skills)
        .map(([id, lv]) => `${SKILL_NAME[id as keyof typeof SKILL_NAME]} ${lv}`)
        .join(', ');
      const t = mkText(colX[0], y, o.name, { fontSize: '15px', color: idx === this.occIdx ? '#ffd75e' : '#ffffff' });
      t.setInteractive({ useHandCursor: true });
      t.on('pointerdown', () => {
        this.occIdx = idx;
        this.buildUi();
      });
      c.add(t);
      c.add(
        mkText(colX[0], y + 20, `${o.desc}  [${skills}]`, {
          fontSize: '14px',
          color: '#cccccc',
          wordWrap: { width: colW - 10 },
        }),
      );
      y += ROW_H;
    });

    // --- middle: traits ------------------------------------------------------
    c.add(mkText(colX[1], topY, 'ĐẶC ĐIỂM', { fontSize: '16px', color: '#9ac8e0' }));
    const pts = this.points;
    c.add(
      mkText(colX[1], topY + 30, `Điểm: ${pts >= 0 ? '+' : ''}${pts}${pts >= 0 ? '  (đủ điểm để bắt đầu)' : '  (cần thêm đặc điểm xấu!)'}`, {
        fontSize: '14px',
        color: pts >= 0 ? '#8ab84a' : '#ff6666',
      }),
    );
    // GĐ15: 21 traits no longer fit one column (21 x 46px overflows
    // an 881px screen), so good/bad sit side by side in two
    // sub-columns inside the middle column. Row height 62px fits a
    // 2-line description at 14px in the ~200px sub-column.
    const subW = Math.floor((colW - 10) / 2);
    const TRAIT_ROW_H = 62;
    const drawTraits = (title: string, list: Trait[], x: number, w: number, y0: number): number => {
      let yy = y0;
      c.add(mkText(x, yy, title, { fontSize: '14px', color: '#9ac8e0' }));
      yy += 22;
      for (const t of list) {
        const on = this.traitIds.includes(t.id);
        if (on) {
          c.add(this.add.rectangle(x - 6, yy - 4, w + 12, TRAIT_ROW_H, 0x3a5a7a, 0.9).setOrigin(0, 0));
        }
        const cost = t.cost > 0 ? `+${t.cost}` : `${t.cost}`;
        const row = mkText(x, yy, `${on ? '[x] ' : '[ ] '}${t.name} (${cost})`, {
          fontSize: '14px',
          color: on ? '#ffd75e' : t.kind === 'good' ? '#a8d88a' : '#e0a8a8',
        });
        row.setInteractive({ useHandCursor: true });
        row.on('pointerdown', () => {
          this.traitIds = toggleTrait(this.traitIds, t.id);
          this.buildUi();
        });
        c.add(row);
        c.add(
          mkText(x + 16, yy + 20, t.desc, {
            fontSize: '14px',
            color: '#cccccc',
            wordWrap: { width: w - 16 },
          }),
        );
        yy += TRAIT_ROW_H;
      }
      return yy;
    };
    const ty = topY + 56;
    drawTraits('Tốt (tốn điểm)', TRAITS.filter((t) => t.kind === 'good'), colX[1], subW, ty);
    drawTraits('Xấu (cho điểm)', TRAITS.filter((t) => t.kind === 'bad'), colX[1] + subW + 10, subW, ty);

    // --- right: appearance + preview + buttons -------------------------------
    // UI polish: swatches 84px apart (was 64 — the 11px labels
    // "Xanh dương" and "Đỏ đậm" touched into one word); labels 13px,
    // centred under each swatch.
    c.add(mkText(colX[2], topY, 'NGOẠI HÌNH', { fontSize: '16px', color: '#9ac8e0' }));
    let ay = topY + 30;
    c.add(mkText(colX[2], ay, 'Áo:', { fontSize: '14px' }));
    ay += 24;
    SHIRT_COLORS.forEach((s, idx: number) => {
      const sw = this.add
        .rectangle(colX[2] + idx * 84, ay, 52, 26, s.color, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(idx === this.shirtIdx ? 3 : 1, idx === this.shirtIdx ? 0xffd75e : 0x888888)
        .setInteractive({ useHandCursor: true });
      sw.on('pointerdown', () => {
        this.shirtIdx = idx;
        this.buildUi();
      });
      c.add(sw);
      const lbl = mkText(colX[2] + idx * 84 + 26, ay + 30, s.name, { fontSize: '14px', color: '#cccccc' });
      lbl.setOrigin(0.5, 0);
      c.add(lbl);
    });
    ay += 56;
    c.add(mkText(colX[2], ay, 'Khăn / thắt lưng:', { fontSize: '14px' }));
    ay += 24;
    ACCENT_COLORS.forEach((s, idx: number) => {
      const sw = this.add
        .rectangle(colX[2] + idx * 84, ay, 52, 26, s.color, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(idx === this.accentIdx ? 3 : 1, idx === this.accentIdx ? 0xffd75e : 0x888888)
        .setInteractive({ useHandCursor: true });
      sw.on('pointerdown', () => {
        this.accentIdx = idx;
        this.buildUi();
      });
      c.add(sw);
      const lbl = mkText(colX[2] + idx * 84 + 26, ay + 30, s.name, { fontSize: '14px', color: '#cccccc' });
      lbl.setOrigin(0.5, 0);
      c.add(lbl);
    });
    // preview: PIXELLAB FIX — the sprite (south idle, breathing via
    // update()) instead of the code-drawn ninja. The old graphics
    // preview stays behind USE_PIXELLAB_NINJA for rollback. The
    // shirt/accent swatches above stay on screen, but their colours
    // no longer change this preview — the sprite's gi/scarf colours
    // are fixed (charcoal/red), as in-game.
    // UI polish: 2x bigger (was ~56px tall, almost no detail visible).
    ay += 64;
    c.add(mkText(colX[2], ay, 'Nhân vật của bạn:', { fontSize: '14px' }));
    const px = colX[2] + 60;
    const py = ay + 150;
    const PS = 2;
    if (USE_PIXELLAB_NINJA) {
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.25);
      g.fillEllipse(px, py - 2, 26 * PS, 8 * PS);
      c.add(g);
      // south row (2) at 2x: figure 56*2 = 112px tall, feet on py —
      // the same size + footing as the old 2x preview.
      this.previewIdleT = 0;
      this.previewSprite = this.add
        .image(px, py, NINJA_SHEETS.idle.key, ninjaFrameIndex('idle', 2, 0))
        .setOrigin(NINJA_ORIGIN_X, NINJA_ORIGIN_Y)
        .setScale(PS);
      c.add(this.previewSprite);
    } else {
      this.previewSprite = null;
      const g = this.add.graphics();
      const shirt = SHIRT_COLORS[this.shirtIdx].color;
      const accent = ACCENT_COLORS[this.accentIdx].color;
      g.fillStyle(0x000000, 0.25);
      g.fillEllipse(px, py - 2, 26 * PS, 8 * PS);
      g.fillStyle(0x2e2e38, 1); // legs + hood
      g.fillRect(px - 8 * PS, py - 18 * PS, 6 * PS, 16 * PS);
      g.fillRect(px + 2 * PS, py - 18 * PS, 6 * PS, 16 * PS);
      g.fillStyle(shirt, 1); // body
      g.fillRect(px - 10 * PS, py - 38 * PS, 20 * PS, 22 * PS);
      g.fillStyle(accent, 1); // sash
      g.fillRect(px - 10 * PS, py - 24 * PS, 20 * PS, 4 * PS);
      g.fillStyle(0x2e2e38, 1); // head
      g.fillRect(px - 10 * PS, py - 56 * PS, 20 * PS, 18 * PS);
      g.fillStyle(0xe0a878, 1); // face
      g.fillRect(px - 6 * PS, py - 50 * PS, 12 * PS, 8 * PS);
      g.fillStyle(accent, 1); // headband + tail
      g.fillRect(px - 10 * PS, py - 56 * PS, 20 * PS, 4 * PS);
      g.fillRect(px - 16 * PS, py - 54 * PS, 6 * PS, 4 * PS);
      g.fillStyle(0x1a1a22, 1); // katana at the hip
      g.fillRect(px + 10 * PS, py - 30 * PS, 4 * PS, 16 * PS);
      c.add(g);
    }
    const occ = OCCUPATIONS[this.occIdx];
    const skillSummary = Object.entries(occ.skills)
      .map(([id, lv]) => `${SKILL_NAME[id as keyof typeof SKILL_NAME]} ${lv}`)
      .join(', ');
    c.add(mkText(colX[2], py + 16, `Nghề: ${occ.name}`, { fontSize: '14px', color: '#ffd75e' }));
    c.add(mkText(colX[2], py + 38, `Kỹ năng đầu: ${skillSummary}`, { fontSize: '14px', color: '#cccccc' }));
    const traitNames = this.traitIds.map((id) => traitById(id)?.name ?? id).join(', ') || 'không có';
    c.add(
      mkText(colX[2], py + 58, `Đặc điểm: ${traitNames}`, {
        fontSize: '14px',
        color: '#cccccc',
        wordWrap: { width: colW },
      }),
    );

    // buttons
    const by = H - 70;
    mkBtn(colX[2], by, 'Ngẫu nhiên [R]', () => this.randomize(), true);
    mkBtn(colX[2] + 190, by, 'BẮT ĐẦU [Enter]', () => this.startGame(), this.canStart);
    if (!this.canStart) {
      c.add(
        mkText(colX[2], by + 34, 'Chưa đủ điểm — thêm đặc điểm xấu (hoặc bỏ bớt đặc điểm tốt).', {
          fontSize: '14px',
          color: '#ff6666',
        }),
      );
    }
    c.add(
      mkText(30, H - 30, 'Chuột: chọn  |  Enter: bắt đầu  |  R: ngẫu nhiên  |  Chết là hết — nhân vật mới mỗi lần chơi lại.', {
        fontSize: '14px',
        color: '#aaaaaa',
      }),
    );
    // portrait-fix: hide the columns / show the rotate prompt as needed.
    this.applyRotateState();
  }
}
