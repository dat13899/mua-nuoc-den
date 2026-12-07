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
import {
  loadGraphicsSettings,
  saveGraphicsSettings,
  nextGraphicsQuality,
  type GraphicsSettings,
} from '../graphicsSettings';
import {
  CHALLENGE_MODES,
  nextChallengeMode,
  type ChallengeModeId,
} from '../campaign';
import {
  isValidRoomCode,
  normalizeRoomCode,
  randomRoomCode,
} from '../netProtocol';
// controls-rework: bảng phím đầy đủ là nguồn duy nhất (src/controls.ts)
// — màn "Điều khiển" trong Cài đặt + bảng ở "Hướng dẫn" đều render
// từ đây, không hard-code bảng phím ở 2 nơi nữa.
// fix-tutorial-rebind (A9): đổi phím — keymap load/save + tryRebind.
import {
  CONTROL_GROUPS,
  REBINDABLE_ACTIONS,
  browserCodeToPhaserCode,
  controlPanelLayout,
  defaultKeymap,
  keyLabel,
  loadKeymap,
  saveKeymap,
  tryRebind,
  type Keymap,
} from '../controls';
// uiux-hud: the menu's vertical budget (compact steps on short
// screens) lives in uilayout.ts so the check can prove the column +
// footer fit at every screen height.
import { menuLayout } from '../uilayout';

export class MenuScene extends Phaser.Scene {
  private difficulty: DifficultyId = 'normal';
  private challengeMode: ChallengeModeId = 'standard';
  private coopCode = '';
  private settings: AudioSettings = loadAudioSettings();
  private touchSettings: TouchSettings = loadTouchSettings();
  private gfxSettings: GraphicsSettings = loadGraphicsSettings();
  private showHelp = false;
  private showSettings = false;
  // controls-rework: màn "Điều khiển" trong Cài đặt (bảng phím đầy đủ
  // PC + cảm ứng, chỉ liệt kê — chưa đổi được phím trong game).
  private showControls = false;
  // fix-tutorial-rebind (A9): đổi phím — keymap hiện tại (localStorage),
  // màn đổi phím (showRebind), phím đang chờ bấm mới (capturingRebind).
  private keymap: Keymap = defaultKeymap();
  private showRebind = false;
  private capturingRebind: string | null = null;
  private rebindMessage = '';
  // Màn thấp (H < 500): panel Điều khiển chia 2 tab vì không đủ chỗ
  // hiện cả PC + cảm ứng cùng lúc.
  private controlsTab: 'pc' | 'touch' = 'pc';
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
    this.gfxSettings = loadGraphicsSettings();
    // fix-tutorial-rebind (A9): keymap đổi phím đã lưu.
    this.keymap = loadKeymap();
    this.showRebind = false;
    this.capturingRebind = null;
    this.rebindMessage = '';
    // portrait-fix: the rotate prompt lives outside `ui` (buildUi
    // destroys + recreates `ui`, the overlay must survive that).
    this.rotateOverlay = new RotateOverlay(this, 100);
    this.buildUi();
    const kb = this.input.keyboard;
    if (kb) {
      // portrait-fix: Enter does nothing in portrait — the prompt
      // says rotate first.
      kb.on('keydown-ENTER', () => {
        // fix-tutorial-rebind (A9): đang chờ bấm phím mới thì Enter
        // không được bắt đầu game mới (nó là phím chờ gán, không nhận).
        if (this.capturingRebind) return;
        if (!isPortrait(this.scale.width, this.scale.height)) this.startNewGame();
      });
      kb.on('keydown-ESC', () => {
        // fix-tutorial-rebind (A9): đang chờ bấm phím mới thì Esc chỉ
        // hủy việc bắt phím, không đóng panel.
        if (this.capturingRebind) {
          this.capturingRebind = null;
          this.rebindMessage = 'Đã hủy đổi phím.';
          this.buildUi();
          return;
        }
        if (this.showHelp || this.showSettings || this.showControls) {
          this.showHelp = false;
          this.showSettings = false;
          this.showControls = false;
          this.buildUi();
        }
      });
      // fix-tutorial-rebind (A9): bắt phím mới khi đang đổi phím.
      kb.on('keydown', (ev: KeyboardEvent) => this.onRebindKey(ev));
    }
    const onResize = (): void => this.buildUi();
    this.scale.on('resize', onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', onResize);
    });
  }

  /** fix-tutorial-rebind (A9): bắt 1 lần nhấn phím khi đang đổi phím.
   *  Phím không gán được (mũi tên / Enter / Tab / Esc / Ctrl...) thì
   *  bỏ qua, vẫn chờ. Trùng phím thì báo holder, vẫn chờ bấm phím
   *  khác (không gán đè lén). Đổi được thì lưu localStorage ngay. */
  private onRebindKey(ev: KeyboardEvent): void {
    if (!this.capturingRebind) return;
    const action = REBINDABLE_ACTIONS.find((a) => a.id === this.capturingRebind);
    if (!action) {
      this.capturingRebind = null;
      return;
    }
    const code = browserCodeToPhaserCode(ev.code);
    if (!code) return;
    const res = tryRebind(this.keymap, action.id, code);
    if (res.ok) {
      this.keymap = res.map;
      saveKeymap(this.keymap);
      this.rebindMessage = `Đã đổi ${action.label} thành [${keyLabel(code)}] — vào game là có hiệu lực.`;
      this.capturingRebind = null;
    } else if (res.reason === 'conflict') {
      this.rebindMessage = `Phím [${keyLabel(code)}] đã dùng cho ${res.holder} — bấm phím khác (Esc để hủy).`;
    } else {
      this.rebindMessage = `Phím [${keyLabel(code)}] không đổi được — chỉ dùng phím chữ/số/F1–F12/Space/Shift.`;
    }
    this.buildUi();
  }

  private startNewGame(): void {
    this.registry.set('difficulty', this.difficulty);
    this.registry.set('challengeMode', this.challengeMode);
    this.registry.set('coopCode', this.coopCode);
    this.registry.remove('zoneMapOverride');
    this.registry.remove('zoneTransfer');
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
    this.registry.set('coopCode', this.coopCode);
    this.registry.remove('zoneMapOverride');
    this.registry.remove('zoneTransfer');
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
    // uiux-hud: the vertical budget (startY / button steps / padding)
    // comes from menuLayout — at 844x390 the old 52px steps pushed
    // the last button to y=424, past the footer at 360 and off-screen.
    const save = readSave();
    const ml = menuLayout(H, !!save);
    const compact = ml.compact;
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
      // Mobile: nút chính cao >= 44px để bấm bằng ngón tay (18px
      // chữ + padding dọc 12px — giữ 12px cả ở compact, xem
      // menuLayout: chỗ tiết kiệm nằm ở bước nút và khoảng cách).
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
    const titleY = ml.titleY;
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

    // uiux-hud: when the bad-save notice shows on a compact screen
    // it sits at y=76..94, so the column starts 24px lower (the
    // notice can only show when there is NO save to continue, so the
    // shifted column still ends before the footer — see check_uiux).
    let y = ml.startY + (this.badSaveDiscarded && compact ? 24 : 0);
    if (save) {
      mkBtn(colX, y, `▶  Tiếp tục — ${saveSummary(save)}`, () => this.continueGame());
      y += ml.btnStep;
    }
    c.add(mkText(colX, y, 'Độ khó:', { fontSize: '16px', color: '#9ac8e0' }));
    const modeSpec = CHALLENGE_MODES[this.challengeMode];
    const modeBtn = mkText(colX + 86, y - 2, `Chế độ: ${modeSpec.shortName} ▸`, {
      fontSize: '14px',
      color: '#ffe082',
      backgroundColor: '#3f5242',
    });
    modeBtn.setInteractive({ useHandCursor: true });
    modeBtn.setPadding(8, 4);
    modeBtn.on('pointerdown', () => {
      this.challengeMode = nextChallengeMode(this.challengeMode);
      this.buildUi();
    });
    c.add(modeBtn);
    const coopBtn = mkText(
      colX + 86 + Math.round(modeBtn.width) + 10,
      y - 2,
      this.coopCode ? `Co-op: ${this.coopCode} ✕` : 'Co-op 2–4 ▸',
      {
        fontSize: '14px',
        color: this.coopCode ? '#7effb2' : '#d6e6ff',
        backgroundColor: this.coopCode ? '#285840' : '#38485c',
      },
    );
    coopBtn.setInteractive({ useHandCursor: true });
    coopBtn.setPadding(8, 4);
    coopBtn.on('pointerdown', () => {
      if (this.coopCode) {
        this.coopCode = '';
        this.buildUi();
        return;
      }
      const suggested = randomRoomCode();
      const raw =
        typeof window !== 'undefined' && typeof window.prompt === 'function'
          ? window.prompt('Nhập mã phòng 4 ký tự để vào cùng bạn bè (hoặc giữ nguyên để tạo phòng mới):', suggested)
          : suggested;
      if (raw === null) return;
      const norm = normalizeRoomCode(raw);
      this.coopCode = isValidRoomCode(norm) ? norm : suggested;
      this.buildUi();
    });
    c.add(coopBtn);
    y += compact ? 24 : 30;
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
    y += diffBtnH + ml.diffGap;
    const desc = mkText(colX, y, difficultyById(this.difficulty).desc, { fontSize: '14px', color: '#dddddd' });
    if (W < 760) desc.setWordWrapWidth(W - 40);
    c.add(desc);
    y += compact ? 28 : 40;
    mkBtn(colX, y, '▶  Chơi mới  [Enter]', () => this.startNewGame());
    y += ml.btnStep;
    mkBtn(colX, y, '🌐 Chơi bản 3D WebGL (F4map)', () => {
      window.location.href = '/';
    });
    y += ml.btnStep;
    mkBtn(colX, y, 'Hướng dẫn', () => {
      this.showHelp = !this.showHelp;
      this.showSettings = false;
      this.showControls = false;
      this.buildUi();
    });
    y += ml.btnStep;
    mkBtn(colX, y, 'Cài đặt', () => {
      this.showSettings = !this.showSettings;
      this.showHelp = false;
      this.showControls = false;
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
      // controls-rework: bảng phím đầy đủ (PC, theo nhóm) — cùng nguồn
      // với màn Điều khiển trong Cài đặt (src/controls.ts).
      this.renderControlsPanel(c, mkText, false);
    }

    if (this.showControls) {
      // controls-rework: màn "Điều khiển" trong Cài đặt — bảng đầy đủ
      // PC + cảm ứng, chỉ liệt kê (chưa đổi được phím trong game).
      this.renderControlsPanel(c, mkText, true);
    }

    if (this.showSettings) {
      const panelW = 360;
      const sp = placePanel(panelW);
      const sx = sp.x;
      const sy = ml.startY;
      // Merged: content-derived height 288 — rows end at the sy+254
      // note (~sy+271) + bottom pad, incl. the Controls button at
      // sy+222; at 844x390 (sy=72) the box bottom is 350 < footerTop 364.
      // uiux-fix (3a): nền đặc như panel Điều khiển (0,95 lộ chữ sau).
      c.add(this.add.rectangle(sx - 10, sy - 10, panelW, 288, 0x222222, 1).setOrigin(0, 0));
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
      const gfxShort =
        this.gfxSettings.quality === 'low' ? 'Thấp' : this.gfxSettings.quality === 'medium' ? 'TB' : 'Cao';
      const gfxBtn = mkText(sx + 165, sy + 62, `Đồ họa: ${gfxShort}`, {
        fontSize: '14px',
        backgroundColor: '#3f6a52',
      });
      gfxBtn.setInteractive({ useHandCursor: true });
      gfxBtn.setPadding(8, 8);
      gfxBtn.on('pointerdown', () => {
        this.gfxSettings.quality = nextGraphicsQuality(this.gfxSettings.quality);
        saveGraphicsSettings(this.gfxSettings);
        this.buildUi();
      });
      c.add(gfxBtn);
      const shake = mkText(sx, sy + 94, `Rung màn hình: ${this.settings.shake ? 'BẬT' : 'TẮT'}`, {
        fontSize: '14px',
        backgroundColor: '#4a6a8a',
      });
      shake.setInteractive({ useHandCursor: true });
      shake.setPadding(8, 8);
      shake.on('pointerdown', () => {
        this.settings.shake = !this.settings.shake;
        this.persistSettings();
        this.buildUi();
      });
      c.add(shake);
      const styleShort = this.gfxSettings.playerStyle === 'ninja' ? 'Ninja' : '1993';
      const styleBtn = mkText(sx + 185, sy + 94, `NV: ${styleShort}`, {
        fontSize: '14px',
        backgroundColor: '#5a5a3a',
      });
      styleBtn.setInteractive({ useHandCursor: true });
      styleBtn.setPadding(8, 8);
      styleBtn.on('pointerdown', () => {
        this.gfxSettings.playerStyle = this.gfxSettings.playerStyle === 'survivor1993' ? 'ninja' : 'survivor1993';
        saveGraphicsSettings(this.gfxSettings);
        this.buildUi();
      });
      c.add(styleBtn);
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
      // controls-rework: mở màn "Điều khiển" (bảng phím đầy đủ PC +
      // cảm ứng, chỉ liệt kê — chưa đổi được phím trong game).
      const controlsBtn = mkText(sx, sy + 222, 'Điều khiển: Xem bảng phím [PC + cảm ứng]', {
        fontSize: '14px',
        backgroundColor: '#4a6a8a',
      });
      controlsBtn.setInteractive({ useHandCursor: true });
      controlsBtn.setPadding(10, 8);
      controlsBtn.on('pointerdown', () => {
        this.showControls = true;
        this.showSettings = false;
        this.buildUi();
      });
      c.add(controlsBtn);
      c.add(mkText(sx, sy + 254, 'Âm lượng / tắt tiếng áp dụng ngay khi vào game.', { fontSize: '14px', color: '#aaaaaa' }));
    }

    const footer = mkText(cx, H - 30, 'Chết là hết — lưu tự động mỗi giờ trong game; chết thì mất luôn bản lưu.', {
      fontSize: '16px',
      color: '#aaaaaa',
    }).setOrigin(0.5, 0);
    if (W < 760 || compact) {
      // Màn hẹp: wrap 2 dòng, neo đáy thay vì tràn 2 bên. Compact
      // (điện thoại ngang): neo đáy luôn, để footer không đè lên cột
      // nút — footer 14px neo đáy chiếm H-26..H-8, cột nút kết thúc
      // trước đó (xem menuLayout.endY / footerTop).
      footer.setWordWrapWidth(W - 40);
      footer.setFontSize(14);
      footer.setOrigin(0.5, 1);
      footer.setPosition(cx, H - 8);
    }
    c.add(footer);
    // portrait-fix: hide the menu / show the rotate prompt as needed.
    this.applyRotateState();
  }

  /** Vẽ panel bảng phím đầy đủ (dùng chung cho "Hướng dẫn" và màn
   *  "Điều khiển" trong Cài đặt — cùng nguồn src/controls.ts).
   *  includeTouch=false: chỉ PC (Hướng dẫn); true: PC + cảm ứng.
   *  Màn thấp (H < 500): panel tràn từ y=8, chia tab [Bàn phím] /
   *  [Cảm ứng] vì không đủ chỗ hiện cả 2 cùng lúc. */
  private renderControlsPanel(
    c: Phaser.GameObjects.Container,
    mkText: (
      x: number,
      y: number,
      text: string,
      style: { fontSize?: string; color?: string; backgroundColor?: string },
    ) => Phaser.GameObjects.Text,
    includeTouch: boolean,
  ): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const L = controlPanelLayout(W, H, includeTouch, this.controlsTab);
    const px = L.panelX;
    const py = L.panelY;
    // uiux-fix (3a): nền panel PHẢI đặc (alpha 1) — 0,95 để lộ 5%
    // chữ menu phía sau (thấy mờ "Độ khó", "[ ] Khó"...). Rect đã phủ
    // kín nội dung (px-10..px+panelW-10, py-10..py+panelH-10), chỉ
    // sai alpha.
    c.add(this.add.rectangle(px - 10, py - 10, L.panelW, L.panelH, 0x222222, 1).setOrigin(0, 0));
    c.add(mkText(px, py, 'ĐIỀU KHIỂN', { fontSize: '16px', color: '#9ac8e0' }));
    const close = mkText(px + L.panelW - 70, py - 4, '✕ Đóng', { fontSize: '16px', backgroundColor: '#4a6a8a' });
    close.setInteractive({ useHandCursor: true });
    close.setPadding(10, 10);
    close.on('pointerdown', () => {
      this.showControls = false;
      this.showHelp = false;
      this.showRebind = false;
      this.capturingRebind = null;
      this.buildUi();
    });
    c.add(close);
    // fix-tutorial-rebind (A9): màn Đổi phím — render thay bảng phím
    // khi bấm [Đổi phím]; xem renderRebindPanel.
    const rebindBtn = mkText(px + L.panelW - 210, py - 4, 'Đổi phím', { fontSize: '16px', backgroundColor: '#4a6a8a' });
    rebindBtn.setInteractive({ useHandCursor: true });
    rebindBtn.setPadding(10, 10);
    rebindBtn.on('pointerdown', () => {
      this.showRebind = true;
      this.capturingRebind = null;
      this.rebindMessage = '';
      this.buildUi();
    });
    c.add(rebindBtn);
    if (this.showRebind) {
      this.renderRebindPanel(c, mkText, px, py, L.panelW, L.panelH);
      return;
    }
    let y = py + 28;
    if (L.compact) {
      // Tab [Bàn phím] / [Cảm ứng] (chỉ màn thấp).
      const tabBtn = (x: number, label: string, tab: 'pc' | 'touch'): void => {
        const sel = this.controlsTab === tab;
        const b = mkText(x, y, label, {
          fontSize: '14px',
          backgroundColor: sel ? '#3a5a7a' : '#3d3d3d',
          color: sel ? '#ffd75e' : '#ffffff',
        });
        b.setInteractive({ useHandCursor: true });
        b.setPadding(8, 6);
        b.on('pointerdown', () => {
          this.controlsTab = tab;
          this.buildUi();
        });
        c.add(b);
      };
      tabBtn(px, '[Bàn phím]', 'pc');
      tabBtn(px + 110, '[Cảm ứng]', 'touch');
      y += 30;
    }
    const headers = new Set<string>([...CONTROL_GROUPS, 'Cảm ứng']);
    // uiux-fix (3b): render theo cột đã chia theo nhóm (L.columns) —
    // không cắt đều theo số học nữa (cột cũ bắt đầu giữa nhóm mà thiếu
    // tiêu đề, vd mục Sức khỏe ở đầu cột 2).
    for (let col = 0; col < L.columns.length; col++) {
      const colLines = L.columns[col];
      for (let r = 0; r < colLines.length; r++) {
        const line = colLines[r];
        c.add(mkText(px + col * L.colW, y + r * L.rowH, line, {
          fontSize: `${L.fontPx}px`,
          color: headers.has(line) ? '#9ac8e0' : '#dddddd',
        }));
      }
    }
    // uiux-fix (3b): màn thấp bỏ dòng ghi chú (đủ chỗ cho 17 hàng/cột
    // — xem controlPanelLayout); desktop vẫn hiện.
    // fix-tutorial-rebind (A9): phím HAY DÙNG đổi được (xem [Đổi phím]
    // góc trên) — dòng ghi chú cũ nói phím không đổi được đã bỏ.
    if (L.showNote) {
      c.add(mkText(px, py + L.panelH - 24, 'Bấm [Đổi phím] để đổi phím hay dùng — đổi xong lưu lại, vào game là có hiệu lực.', {
        fontSize: '14px',
        color: '#aaaaaa',
      }));
    }
  }

  /** fix-tutorial-rebind (A9): màn Đổi phím — 13 phím hay dùng (xem
   *  REBINDABLE_ACTIONS trong src/controls.ts), 2 cột x 7 hàng.
   *  Bấm vào phím rồi nhấn phím mới để đổi; trùng thì báo, không gán
   *  đè lén; [Đặt lại mặc định] trả về phím gốc. */
  private renderRebindPanel(
    c: Phaser.GameObjects.Container,
    mkText: (
      x: number,
      y: number,
      text: string,
      style: { fontSize?: string; color?: string; backgroundColor?: string },
    ) => Phaser.GameObjects.Text,
    px: number,
    py: number,
    panelW: number,
    panelH: number,
  ): void {
    let y = py + 28;
    c.add(mkText(px, y, 'ĐỔI PHÍM — bấm vào 1 phím rồi nhấn phím mới (Esc để hủy)', {
      fontSize: '14px',
      color: '#ffd75e',
    }));
    y += 26;
    c.add(mkText(px, y, 'Chỉ đổi được phím hay dùng (di chuyển, chém, tương tác, xô, nạp đạn, túi đồ, lén, chạy, chế tạo, sức khỏe).', {
      fontSize: '14px',
      color: '#aaaaaa',
    }));
    y += 26;
    const colW = Math.floor((panelW - 20) / 2);
    const rowH = 30;
    REBINDABLE_ACTIONS.forEach((a, i) => {
      const col = Math.floor(i / 7);
      const row = i % 7;
      const x = px + col * colW;
      const ry = y + row * rowH;
      const capturing = this.capturingRebind === a.id;
      c.add(mkText(x, ry, a.label, { fontSize: '14px', color: capturing ? '#ffd75e' : '#dddddd' }));
      const b = mkText(x + 170, ry - 2, capturing ? 'Nhấn phím mới…' : `[${keyLabel(this.keymap[a.id] ?? a.id)}]`, {
        fontSize: '14px',
        backgroundColor: capturing ? '#8a6a26' : '#4a6a8a',
      });
      b.setInteractive({ useHandCursor: true });
      b.setPadding(8, 4);
      b.on('pointerdown', () => {
        this.capturingRebind = capturing ? null : a.id;
        this.rebindMessage = '';
        this.buildUi();
      });
      c.add(b);
    });
    const btnY = y + 7 * rowH + 8;
    const reset = mkText(px, btnY, 'Đặt lại mặc định', { fontSize: '14px', backgroundColor: '#8a3a26' });
    reset.setInteractive({ useHandCursor: true });
    reset.setPadding(10, 8);
    reset.on('pointerdown', () => {
      this.keymap = defaultKeymap();
      saveKeymap(this.keymap);
      this.capturingRebind = null;
      this.rebindMessage = 'Đã đặt lại phím mặc định.';
      this.buildUi();
    });
    c.add(reset);
    const back = mkText(px + 190, btnY, '← Về bảng phím', { fontSize: '14px', backgroundColor: '#4a6a8a' });
    back.setInteractive({ useHandCursor: true });
    back.setPadding(10, 8);
    back.on('pointerdown', () => {
      this.showRebind = false;
      this.capturingRebind = null;
      this.buildUi();
    });
    c.add(back);
    if (this.rebindMessage) {
      c.add(mkText(px, btnY + 44, this.rebindMessage, { fontSize: '14px', color: '#ffd75e' }));
    }
    void panelH;
  }
}
