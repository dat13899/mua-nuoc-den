// GĐ10 — Main menu (Project Zomboid-style).
// Boots first (see main.ts): title, New Game (with difficulty),
// Continue (when a save exists), How to play, Settings (volume /
// mute / screen shake). Continue skips character creation and loads
// the save straight into MapScene; New Game goes to CreationScene
// with the chosen difficulty in the registry ('difficulty').
// A stale / corrupt save is discarded cleanly with a notice — the
// game never bricks on a bad save (see save.ts).

import Phaser from 'phaser';
import { UI_FONT, isPortrait, rotateOverlayLayout } from '../ui';
import { RotateOverlay } from '../rotateOverlay';
import { DIFFICULTY_IDS, difficultyById, type DifficultyId } from '../difficulty';
import { discardBadSave, readSave, saveSummary } from '../save';
import { loadAudioSettings, saveAudioSettings, type AudioSettings } from '../audio';
import { loadTouchSettings, saveTouchSettings, type TouchSettings } from '../touch';

const CONTROLS: [string, string][] = [
  ['WASD / Mũi tên', 'Di chuyển'],
  ['Shift', 'Chạy (ồn hơn, tốn mệt)'],
  ['J / Click chuột', 'Chém vũ khí'],
  ['E', 'Tương tác (cửa, tủ, bếp, xe...)'],
  ['I / Tab', 'Túi đồ'],
  ['H', 'Sức khỏe (băng bó, khâu, nẹp)'],
  ['K', 'Kỹ năng'],
  ['M', 'Lén lút'],
  ['C', 'Chế tạo'],
  ['G', 'Cuốc đất (cần cuốc)'],
  ['V', 'Đào giun (cần xẻng tay)'],
  ['1 / 2', 'Ăn / Uống nhanh'],
  ['Q', 'Còi xe (khi đang lái)'],
  ['Esc', 'Đóng bảng / Tạm dừng'],
  ['Lăn chuột', 'Zoom'],
  ['Kéo chuột', 'Xem xung quanh'],
];

export class MenuScene extends Phaser.Scene {
  private difficulty: DifficultyId = 'normal';
  private settings: AudioSettings = loadAudioSettings();
  private touchSettings: TouchSettings = loadTouchSettings();
  private showHelp = false;
  private showSettings = false;
  private badSaveDiscarded = false;
  private ui: Phaser.GameObjects.Container | null = null;
  // portrait-fix: the rotate prompt (depth 100, above the ui container).
  private rotateOverlay: RotateOverlay | null = null;

  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    this.badSaveDiscarded = discardBadSave();
    this.settings = loadAudioSettings();
    this.touchSettings = loadTouchSettings();
    // portrait-fix: the rotate prompt lives outside `ui` (buildUi
    // destroys + recreates `ui`, the overlay must survive that).
    this.rotateOverlay = new RotateOverlay(this, 100);
    this.buildUi();
    const kb = this.input.keyboard;
    if (kb) {
      // portrait-fix: Enter does nothing in portrait — the prompt
      // says rotate first.
      kb.on('keydown-ENTER', () => {
        if (!isPortrait(this.scale.width, this.scale.height)) this.startNewGame();
      });
      kb.on('keydown-ESC', () => {
        if (this.showHelp || this.showSettings) {
          this.showHelp = false;
          this.showSettings = false;
          this.buildUi();
        }
      });
    }
    const onResize = (): void => this.buildUi();
    this.scale.on('resize', onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', onResize);
    });
  }

  private startNewGame(): void {
    this.registry.set('difficulty', this.difficulty);
    this.registry.remove('continueSave');
    this.scene.start('CreationScene');
  }

  private continueGame(): void {
    const save = readSave();
    if (!save) {
      this.buildUi();
      return;
    }
    this.registry.set('continueSave', save);
    this.registry.set('difficulty', save.difficulty);
    this.scene.start('MapScene');
  }

  private persistSettings(): void {
    saveAudioSettings(this.settings);
  }

  /** portrait-fix: in portrait the menu is replaced by ONE centred
   *  rotate prompt — the whole menu UI is hidden (hiding the container
   *  also blocks its buttons: Phaser skips invisible objects in
   *  hitTest). Rotating back shows the menu exactly as it was; no
   *  rebuild needed. Called at the end of buildUi() (which runs on
   *  every resize). */
  private applyRotateState(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const portrait = isPortrait(W, H);
    this.ui?.setVisible(!portrait);
    this.rotateOverlay?.update(rotateOverlayLayout(W, H), (x, y) => ({ x, y }), 1);
  }

  private buildUi(): void {
    if (this.ui) this.ui.destroy();
    const W = this.scale.width;
    const H = this.scale.height;
    const c = this.add.container(0, 0).setScrollFactor(0).setDepth(10);
    this.ui = c;
    // Mobile: màn hình thấp (điện thoại ngang) thì gọn lại để nút không
    // tràn; màn hẹp thì panel Help/Settings căn giữa thay vì đặt cạnh
    // cột menu (cạnh phải không còn chỗ).
    const compact = H < 500;
    // Fix cột menu hẹp: nút là Text nên trước đây rộng = độ dài chữ
    // (~400-500px) — đổi cx-200 chỉ dịch trái chứ không nới rộng.
    // Giờ cột rộng ~800px (căn giữa, chừa lề 40px trên màn hẹp) và nút
    // có chiều rộng cố định bằng setFixedSize trong mkBtn.
    const colW = Math.min(800, W - 40);
    const colX = Math.floor((W - colW) / 2);
    // Panel Help/Settings: đặt cạnh cột menu nếu còn chỗ, không thì căn
    // giữa (che menu — khi đó cần nút ✕ Đóng riêng).
    const placePanel = (panelW: number): { x: number; side: boolean } => {
      const sideX = colX + colW + 40;
      if (sideX + panelW <= W - 20) return { x: sideX, side: true };
      return { x: Math.floor((W - panelW) / 2), side: false };
    };
    const mkText = (
      x: number,
      y: number,
      text: string,
      style: { fontSize?: string; color?: string; backgroundColor?: string },
    ): Phaser.GameObjects.Text =>
      this.add
        .text(x, y, text, {
          fontFamily: UI_FONT,
          fontSize: style.fontSize ?? '14px',
          color: style.color ?? '#ffffff',
          backgroundColor: style.backgroundColor,
          padding: { x: 6, y: 3 },
        })
        .setScrollFactor(0);
    const mkBtn = (
      x: number,
      y: number,
      label: string,
      cb: () => void,
      enabled = true,
    ): Phaser.GameObjects.Text => {
      const b = mkText(x, y, label, {
        fontSize: '18px',
        backgroundColor: enabled ? '#4a6a8a' : '#555555',
        color: enabled ? '#ffffff' : '#aaaaaa',
      });
      b.setInteractive({ useHandCursor: true });
      // Mobile: nút chính cao >= 44px để bấm bằng ngón tay.
      b.setPadding(16, 12);
      // Cột menu rộng 800px: nút có chiều rộng cố định (Text.setFixedSize
      // với height 0 giữ chiều cao tự nhiên); nhãn căn trái trong thanh
      // nút, vùng bấm phủ hết chiều rộng cột.
      b.setFixedSize(colW, 0);
      if (enabled) b.on('pointerdown', cb);
      c.add(b);
      return b;
    };

    c.add(this.add.rectangle(0, 0, W, H, 0x14161a, 1).setOrigin(0, 0));
    const cx = Math.floor(W / 2);
    const titleY = compact ? 16 : 40;
    const subY = compact ? 52 : 90;
    c.add(mkText(cx, titleY, 'SỐNG SÓT Ở HÀ NỘI', { fontSize: compact ? '30px' : '36px', color: '#ffd75e' }).setOrigin(0.5, 0));
    const subtitle = mkText(cx, subY, 'Sinh tồn zombie kiểu Project Zomboid — bản đồ thật Hồ Hoàng Cầu, Hà Nội', {
      fontSize: '16px',
      color: '#cccccc',
    }).setOrigin(0.5, 0);
    if (W < 760) subtitle.setWordWrapWidth(W - 40);
    c.add(subtitle);
    if (this.badSaveDiscarded) {
      c.add(
        mkText(cx, compact ? 76 : 118, 'Lưu cũ không tương thích với bản này nên đã xóa — chơi mới nhé.', {
          fontSize: '14px',
          color: '#ff8888',
        }).setOrigin(0.5, 0),
      );
    }

    let y = compact ? 96 : 160;
    const save = readSave();
    if (save) {
      mkBtn(colX, y, `▶  Tiếp tục — ${saveSummary(save)}`, () => this.continueGame());
      y += 52;
    }
    c.add(mkText(colX, y, 'Độ khó:', { fontSize: '16px', color: '#9ac8e0' }));
    y += 30;
    let dx = colX;
    // fix1: đo chiều cao thật của nút độ khó — nút cao ~46px (chữ 16px
    // + padding dọc 13px mỗi bên) mà trước đây y chỉ +30 nên dòng mô
    // tả độ khó nằm CHỒNG lên đáy nút (~0px). Chừa thêm 10px.
    let diffBtnH = 0;
    for (const id of DIFFICULTY_IDS) {
      const d = difficultyById(id);
      const sel = this.difficulty === id;
      const b = mkText(dx, y, `${sel ? '[x] ' : '[ ] '}${d.name}`, {
        fontSize: '16px',
        color: sel ? '#ffd75e' : '#ffffff',
        // UI polish: the unselected option was grey-on-dark-grey and
        // much harder to read than the selected one — lighten its backing.
        backgroundColor: sel ? '#3a5a7a' : '#3d3d3d',
      });
      b.setInteractive({ useHandCursor: true });
      // Mobile: ô độ khó cao ~44px (16px + padding dọc 13*2).
      b.setPadding(8, 13);
      b.on('pointerdown', () => {
        this.difficulty = id;
        this.buildUi();
      });
      c.add(b);
      diffBtnH = Math.max(diffBtnH, b.height);
      dx += 110;
    }
    y += diffBtnH + 10;
    const desc = mkText(colX, y, difficultyById(this.difficulty).desc, { fontSize: '14px', color: '#dddddd' });
    if (W < 760) desc.setWordWrapWidth(W - 40);
    c.add(desc);
    y += 40;
    mkBtn(colX, y, '▶  Chơi mới  [Enter]', () => this.startNewGame());
    y += 52;
    mkBtn(colX, y, 'Hướng dẫn', () => {
      this.showHelp = !this.showHelp;
      this.showSettings = false;
      this.buildUi();
    });
    y += 52;
    mkBtn(colX, y, 'Cài đặt', () => {
      this.showSettings = !this.showSettings;
      this.showHelp = false;
      this.buildUi();
    });

    // Mobile: panel che mất nút menu bên dưới nên cần nút đóng riêng
    // (chỉ khi panel là overlay căn giữa; panel đặt cạnh cột menu thì
    // nút menu vẫn bấm được để tắt).
    const closeBtn = (px: number, py: number, side: boolean): void => {
      if (side) return;
      const x = mkText(px, py, '✕ Đóng', { fontSize: '16px', backgroundColor: '#4a6a8a' });
      x.setInteractive({ useHandCursor: true });
      x.setPadding(10, 10);
      x.on('pointerdown', () => {
        this.showHelp = false;
        this.showSettings = false;
        this.buildUi();
      });
      c.add(x);
    };

    if (this.showHelp) {
      // Mobile: màn thấp thì bảng 2 cột cho gọn chiều cao.
      const twoCol = compact && W >= 760;
      const panelW = twoCol ? 700 : 360;
      const hp = placePanel(panelW);
      const hx = hp.x;
      const hy = compact ? 96 : 160;
      const rows = twoCol ? Math.ceil(CONTROLS.length / 2) : CONTROLS.length;
      const panelH = rows * 26 + 40;
      c.add(this.add.rectangle(hx - 10, hy - 10, panelW, panelH, 0x222222, 0.95).setOrigin(0, 0));
      c.add(mkText(hx, hy, 'ĐIỀU KHIỂN', { fontSize: '16px', color: '#9ac8e0' }));
      closeBtn(hx + panelW - 70, hy - 4, hp.side);
      CONTROLS.forEach(([k, v], i) => {
        const col = twoCol ? Math.floor(i / rows) : 0;
        const row = twoCol ? i % rows : i;
        c.add(mkText(hx + col * 350, hy + 28 + row * 26, `${k} — ${v}`, { fontSize: '14px', color: '#dddddd' }));
      });
    }

    if (this.showSettings) {
      const panelW = 360;
      const sp = placePanel(panelW);
      const sx = sp.x;
      const sy = compact ? 96 : 160;
      c.add(this.add.rectangle(sx - 10, sy - 10, panelW, 284, 0x222222, 0.95).setOrigin(0, 0));
      c.add(mkText(sx, sy, 'CÀI ĐẶT', { fontSize: '16px', color: '#9ac8e0' }));
      closeBtn(sx + panelW - 70, sy - 4, sp.side);
      c.add(mkText(sx, sy + 30, `Âm lượng: ${Math.round(this.settings.volume * 100)}%`, { fontSize: '14px' }));
      const minus = mkText(sx + 200, sy + 30, '[-]', { fontSize: '14px', backgroundColor: '#4a6a8a' });
      minus.setInteractive({ useHandCursor: true });
      minus.setPadding(8, 8);
      minus.on('pointerdown', () => {
        this.settings.volume = Math.max(0, Math.round((this.settings.volume - 0.1) * 10) / 10);
        this.persistSettings();
        this.buildUi();
      });
      c.add(minus);
      const plus = mkText(sx + 240, sy + 30, '[+]', { fontSize: '14px', backgroundColor: '#4a6a8a' });
      plus.setInteractive({ useHandCursor: true });
      plus.setPadding(8, 8);
      plus.on('pointerdown', () => {
        this.settings.volume = Math.min(1, Math.round((this.settings.volume + 0.1) * 10) / 10);
        this.persistSettings();
        this.buildUi();
      });
      c.add(plus);
      const mute = mkText(sx, sy + 62, `Tắt tiếng: ${this.settings.muted ? 'BẬT' : 'TẮT'}`, {
        fontSize: '14px',
        backgroundColor: '#4a6a8a',
      });
      mute.setInteractive({ useHandCursor: true });
      mute.setPadding(10, 8);
      mute.on('pointerdown', () => {
        this.settings.muted = !this.settings.muted;
        this.persistSettings();
        this.buildUi();
      });
      c.add(mute);
      const shake = mkText(sx, sy + 94, `Rung màn hình: ${this.settings.shake ? 'BẬT' : 'TẮT'}`, {
        fontSize: '14px',
        backgroundColor: '#4a6a8a',
      });
      shake.setInteractive({ useHandCursor: true });
      shake.setPadding(10, 8);
      shake.on('pointerdown', () => {
        this.settings.shake = !this.settings.shake;
        this.persistSettings();
        this.buildUi();
      });
      c.add(shake);
      // Mobile: 3 hàng cài đặt cảm ứng (bấm để đổi giá trị, lưu ngay).
      const touchRow = (ry: number, label: string, cb: () => void): void => {
        const t = mkText(sx, ry, label, { fontSize: '14px', backgroundColor: '#4a6a8a' });
        t.setInteractive({ useHandCursor: true });
        t.setPadding(10, 8);
        t.on('pointerdown', () => {
          cb();
          saveTouchSettings(this.touchSettings);
          this.buildUi();
        });
        c.add(t);
      };
      const modeLabel =
        this.touchSettings.mode === 'auto' ? 'Tự động' : this.touchSettings.mode === 'on' ? 'Bật' : 'Tắt';
      touchRow(sy + 126, `Điều khiển cảm ứng: ${modeLabel}`, () => {
        this.touchSettings.mode =
          this.touchSettings.mode === 'auto' ? 'on' : this.touchSettings.mode === 'on' ? 'off' : 'auto';
      });
      const sizeLabel =
        this.touchSettings.size === 'S' ? 'Nhỏ (S)' : this.touchSettings.size === 'L' ? 'Lớn (L)' : 'Vừa (M)';
      touchRow(sy + 158, `Cỡ nút cảm ứng: ${sizeLabel}`, () => {
        this.touchSettings.size =
          this.touchSettings.size === 'M' ? 'L' : this.touchSettings.size === 'L' ? 'S' : 'M';
      });
      touchRow(sy + 190, `Tay trái (đổi bên nút): ${this.touchSettings.leftHanded ? 'BẬT' : 'TẮT'}`, () => {
        this.touchSettings.leftHanded = !this.touchSettings.leftHanded;
      });
      c.add(mkText(sx, sy + 222, 'Âm lượng / tắt tiếng áp dụng ngay khi vào game.', { fontSize: '14px', color: '#aaaaaa' }));
    }

    const footer = mkText(cx, H - 30, 'Chết là hết — lưu tự động mỗi giờ trong game; chết thì mất luôn bản lưu.', {
      fontSize: '16px',
      color: '#aaaaaa',
    }).setOrigin(0.5, 0);
    if (W < 760) {
      // Màn hẹp: wrap 2 dòng, neo đáy thay vì tràn 2 bên.
      footer.setWordWrapWidth(W - 40);
      footer.setFontSize(14);
      footer.setOrigin(0.5, 1);
      footer.setPosition(cx, H - 8);
    }
    c.add(footer);
    // portrait-fix: hide the menu / show the rotate prompt as needed.
    this.applyRotateState();
  }
}
