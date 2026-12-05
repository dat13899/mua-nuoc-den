// GĐ10 — Main menu (Project Zomboid-style).
// Boots first (see main.ts): title, New Game (with difficulty),
// Continue (when a save exists), How to play, Settings (volume /
// mute / screen shake). Continue skips character creation and loads
// the save straight into MapScene; New Game goes to CreationScene
// with the chosen difficulty in the registry ('difficulty').
// A stale / corrupt save is discarded cleanly with a notice — the
// game never bricks on a bad save (see save.ts).

import Phaser from 'phaser';
import { UI_FONT } from '../ui';
import { DIFFICULTY_IDS, difficultyById, type DifficultyId } from '../difficulty';
import { discardBadSave, readSave, saveSummary } from '../save';
import { loadAudioSettings, saveAudioSettings, type AudioSettings } from '../audio';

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
  private showHelp = false;
  private showSettings = false;
  private badSaveDiscarded = false;
  private ui: Phaser.GameObjects.Container | null = null;

  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    this.badSaveDiscarded = discardBadSave();
    this.settings = loadAudioSettings();
    this.buildUi();
    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-ENTER', () => this.startNewGame());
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
      if (enabled) b.on('pointerdown', cb);
      c.add(b);
      return b;
    };

    c.add(this.add.rectangle(0, 0, W, H, 0x14161a, 1).setOrigin(0, 0));
    const cx = Math.floor(W / 2);
    c.add(mkText(cx, 40, 'SỐNG SÓT Ở HÀ NỘI', { fontSize: '36px', color: '#ffd75e' }).setOrigin(0.5, 0));
    c.add(
      mkText(cx, 90, 'Sinh tồn zombie kiểu Project Zomboid — bản đồ thật Hồ Hoàng Cầu, Hà Nội', {
        fontSize: '16px',
        color: '#cccccc',
      }).setOrigin(0.5, 0),
    );
    if (this.badSaveDiscarded) {
      c.add(
        mkText(cx, 118, 'Lưu cũ không tương thích với bản này nên đã xóa — chơi mới nhé.', {
          fontSize: '14px',
          color: '#ff8888',
        }).setOrigin(0.5, 0),
      );
    }

    let y = 160;
    const save = readSave();
    if (save) {
      mkBtn(cx - 200, y, `▶  Tiếp tục — ${saveSummary(save)}`, () => this.continueGame());
      y += 52;
    }
    c.add(mkText(cx - 200, y, 'Độ khó:', { fontSize: '16px', color: '#9ac8e0' }));
    y += 30;
    let dx = cx - 200;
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
      b.on('pointerdown', () => {
        this.difficulty = id;
        this.buildUi();
      });
      c.add(b);
      dx += 110;
    }
    y += 30;
    c.add(mkText(cx - 200, y, difficultyById(this.difficulty).desc, { fontSize: '14px', color: '#dddddd' }));
    y += 40;
    mkBtn(cx - 200, y, '▶  Chơi mới  [Enter]', () => this.startNewGame());
    y += 52;
    mkBtn(cx - 200, y, 'Hướng dẫn', () => {
      this.showHelp = !this.showHelp;
      this.showSettings = false;
      this.buildUi();
    });
    y += 52;
    mkBtn(cx - 200, y, 'Cài đặt', () => {
      this.showSettings = !this.showSettings;
      this.showHelp = false;
      this.buildUi();
    });

    if (this.showHelp) {
      const hy = 160;
      const hx = cx + 250;
      c.add(this.add.rectangle(hx - 10, hy - 10, 360, CONTROLS.length * 26 + 40, 0x222222, 0.95).setOrigin(0, 0));
      c.add(mkText(hx, hy, 'ĐIỀU KHIỂN', { fontSize: '16px', color: '#9ac8e0' }));
      CONTROLS.forEach(([k, v], i) => {
        c.add(mkText(hx, hy + 28 + i * 26, `${k} — ${v}`, { fontSize: '14px', color: '#dddddd' }));
      });
    }

    if (this.showSettings) {
      const sy = 160;
      const sx = cx + 250;
      c.add(this.add.rectangle(sx - 10, sy - 10, 360, 190, 0x222222, 0.95).setOrigin(0, 0));
      c.add(mkText(sx, sy, 'CÀI ĐẶT', { fontSize: '16px', color: '#9ac8e0' }));
      c.add(mkText(sx, sy + 30, `Âm lượng: ${Math.round(this.settings.volume * 100)}%`, { fontSize: '14px' }));
      const minus = mkText(sx + 200, sy + 30, '[-]', { fontSize: '14px', backgroundColor: '#4a6a8a' });
      minus.setInteractive({ useHandCursor: true });
      minus.on('pointerdown', () => {
        this.settings.volume = Math.max(0, Math.round((this.settings.volume - 0.1) * 10) / 10);
        this.persistSettings();
        this.buildUi();
      });
      c.add(minus);
      const plus = mkText(sx + 240, sy + 30, '[+]', { fontSize: '14px', backgroundColor: '#4a6a8a' });
      plus.setInteractive({ useHandCursor: true });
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
      shake.on('pointerdown', () => {
        this.settings.shake = !this.settings.shake;
        this.persistSettings();
        this.buildUi();
      });
      c.add(shake);
      c.add(mkText(sx, sy + 126, 'Âm lượng / tắt tiếng áp dụng ngay khi vào game.', { fontSize: '14px', color: '#aaaaaa' }));
    }

    c.add(
      mkText(cx, H - 30, 'Chết là hết — lưu tự động mỗi giờ trong game; chết thì mất luôn bản lưu.', {
        fontSize: '16px',
        color: '#aaaaaa',
      }).setOrigin(0.5, 0),
    );
  }
}
