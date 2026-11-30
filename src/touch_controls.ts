// Audit 7.1: dieu khien cam ung — joystick ao (trai), vung keo ngam (phai),
// nut ban giu + cum nut cham (E/C/B/I/tam dung/nap/luot).
// Chi hien khi phat hien cam ung (pointer coarse / co touch / cham lan dau);
// map thang vao API touch cua InputManager, khong doi luat/sat thuong/toc do game.
import type { InputManager } from './input';

const JOY_RADIUS = 48;
const JOY_DEADZONE = 0.14;

type TouchActionKey = 'interact' | 'reload' | 'dash' | 'build' | 'shop' | 'folk' | 'pause';

interface TouchActionDef {
  key: TouchActionKey;
  label: string;
  title: string;
  cls: string;
}

const SIDE_ACTIONS: TouchActionDef[] = [
  { key: 'build', label: 'XÂY', title: 'Xây làng [C]', cls: 'touch-act-build' },
  { key: 'shop', label: 'GHE', title: 'Ghe hàng [B]', cls: 'touch-act-shop' },
  { key: 'folk', label: 'DÂN', title: 'Dân làng [I]', cls: 'touch-act-folk' },
  { key: 'pause', label: 'II', title: 'Tạm dừng [Esc]', cls: 'touch-act-pause' },
];

export class TouchControls {
  private input: InputManager;
  private canvas: HTMLCanvasElement;
  private isModalOpen: () => boolean;
  private isPlaying: () => boolean;
  private root: HTMLDivElement;
  private joyBase: HTMLDivElement;
  private knob: HTMLDivElement;
  private fireBtn: HTMLButtonElement;
  private joyPointerId = -1;
  private aimPointerId = -1;
  private firePointerId = -1;
  private touchDetected: boolean;
  /** Audit 5.3: mo bang phim tat (nut "?" goc duoi-trai). */
  private onHelp: (() => void) | undefined;

  constructor(
    canvas: HTMLCanvasElement,
    input: InputManager,
    isModalOpen: () => boolean,
    isPlaying: () => boolean,
    onHelp?: () => void
  ) {
    this.canvas = canvas;
    this.input = input;
    this.isModalOpen = isModalOpen;
    this.isPlaying = isPlaying;
    this.onHelp = onHelp;
    this.touchDetected =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;
    if (this.touchDetected) this.input.touchMode = true;

    this.root = document.createElement('div');
    this.root.id = 'touchControls';

    this.joyBase = document.createElement('div');
    this.joyBase.className = 'touch-joy';
    this.joyBase.setAttribute('aria-label', 'Cần di chuyển');
    this.knob = document.createElement('div');
    this.knob.className = 'touch-joy-knob';
    this.joyBase.appendChild(this.knob);
    this.root.appendChild(this.joyBase);

    const side = document.createElement('div');
    side.className = 'touch-side';
    for (const def of SIDE_ACTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'touch-btn ' + def.cls;
      btn.textContent = def.label;
      btn.title = def.title;
      btn.setAttribute('aria-label', def.title);
      this.bindActionButton(btn, def.key);
      side.appendChild(btn);
    }
    // Audit 5.3: nut "?" mo bang phim tat — nam chung cum nut cham goc
    // duoi-trai (XAY/GHE/DAN/II), chi hien khi co cam ung (cung #touchControls).
    // Bang phim tat mac dinh an, tren mobile khong co phim H nen truoc day
    // khong co cach nao mo bang nay bang cham.
    const helpBtn = document.createElement('button');
    helpBtn.type = 'button';
    helpBtn.className = 'touch-btn touch-act-help';
    // Audit2 1.8: nhan PHIM nho duoi dau "?" — truoc day chi co "?" tron
    // lan trong cum XAY/GHE/DAN/II, khong biet la mo bang phim tat.
    helpBtn.innerHTML = '<span class="touch-help-q">?</span><span class="touch-help-lbl">PHÍM</span>';
    helpBtn.title = 'Bảng phím tắt [H]';
    helpBtn.setAttribute('aria-label', 'Bảng phím tắt');
    helpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onHelp?.();
    });
    side.appendChild(helpBtn);
    this.root.appendChild(side);

    const interactBtn = this.makeActionButton('E', 'Tương tác / nhặt đồ [E]', 'touch-act-interact', 'interact');
    this.root.appendChild(interactBtn);
    const reloadBtn = this.makeActionButton('R', 'Nạp đạn [R]', 'touch-act-reload', 'reload');
    this.root.appendChild(reloadBtn);
    const dashBtn = this.makeActionButton('LƯỚT', 'Lướt [Space]', 'touch-act-dash', 'dash');
    this.root.appendChild(dashBtn);

    this.fireBtn = document.createElement('button');
    this.fireBtn.type = 'button';
    this.fireBtn.className = 'touch-btn touch-fire';
    this.fireBtn.textContent = 'BẮN';
    this.fireBtn.title = 'Giữ để bắn';
    this.fireBtn.setAttribute('aria-label', 'Giữ để bắn');
    this.root.appendChild(this.fireBtn);

    document.getElementById('gameStage')?.appendChild(this.root);

    // Laptop lai / trinh duyet doi che do: cham lan dau thi bat dieu khien cam ung.
    window.addEventListener('touchstart', () => this.enableTouch(), { once: true, passive: true });
    this.bindJoystick();
    this.bindAim();
    this.bindFire();
  }

  private makeActionButton(label: string, title: string, cls: string, key: TouchActionKey): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'touch-btn ' + cls;
    btn.textContent = label;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    this.bindActionButton(btn, key);
    return btn;
  }

  private enableTouch(): void {
    if (this.touchDetected) return;
    this.touchDetected = true;
    this.input.touchMode = true;
  }

  /** Game.loop goi moi khung: chi hien khi dang choi that va khong co dialog mo. */
  update(): void {
    const show = this.touchDetected && this.isPlaying() && !this.isModalOpen();
    this.root.classList.toggle('touch-visible', show);
    // Audit2 1.1: danh dau body de CSS landscape chừa cho joystick + nut BAN
    // o hang dock/gear (chi khi dieu khien cam ung that su hien).
    document.body.classList.toggle('touch-on', show);
  }

  private bindActionButton(btn: HTMLButtonElement, key: TouchActionKey): void {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!this.isPlaying() || this.isModalOpen()) return;
      btn.classList.add('touch-active');
      this.pressAction(key);
    });
    const end = () => btn.classList.remove('touch-active');
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
  }

  private pressAction(key: TouchActionKey): void {
    switch (key) {
      case 'interact':
        this.input.pressTouchInteract();
        break;
      case 'reload':
        this.input.pressTouchReload();
        break;
      case 'dash':
        this.input.pressTouchDash();
        break;
      case 'build':
        this.input.pressTouchBuildToggle();
        break;
      case 'shop':
        this.input.pressTouchShopToggle();
        break;
      case 'folk':
        this.input.pressTouchFolkToggle();
        break;
      case 'pause':
        this.input.pressTouchPauseToggle();
        break;
    }
  }

  private bindJoystick(): void {
    this.joyBase.addEventListener('pointerdown', (e) => {
      if (this.joyPointerId !== -1) return;
      e.preventDefault();
      this.joyPointerId = e.pointerId;
      this.joyBase.setPointerCapture(e.pointerId);
      this.moveJoystick(e);
    });
    this.joyBase.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this.moveJoystick(e);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = -1;
      this.input.setTouchMove(0, 0);
      this.knob.style.transform = 'translate(0px, 0px)';
    };
    this.joyBase.addEventListener('pointerup', end);
    this.joyBase.addEventListener('pointercancel', end);
  }

  private moveJoystick(e: PointerEvent): void {
    const rect = this.joyBase.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = (e.clientX - cx) / JOY_RADIUS;
    let dy = (e.clientY - cy) / JOY_RADIUS;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    if (Math.hypot(dx, dy) < JOY_DEADZONE) {
      dx = 0;
      dy = 0;
    }
    this.input.setTouchMove(dx, dy);
    this.knob.style.transform = 'translate(' + dx * JOY_RADIUS + 'px, ' + dy * JOY_RADIUS + 'px)';
  }

  private bindAim(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      if (this.aimPointerId !== -1) return;
      if (!this.isPlaying() || this.isModalOpen()) return;
      // Chi keo ngam o nua phai man hinh — nua trai la vung joystick.
      if (e.clientX < window.innerWidth * 0.45) return;
      // preventDefault chan su kien chuot tuong thich sinh ra sau cham:
      // keo ngam khong duoc hieu thanh bam chuot trai (ban).
      e.preventDefault();
      this.aimPointerId = e.pointerId;
      this.canvas.setPointerCapture(e.pointerId);
      this.input.setTouchAim(e.clientX, e.clientY);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.aimPointerId) return;
      this.input.setTouchAim(e.clientX, e.clientY);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.aimPointerId) return;
      this.aimPointerId = -1;
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  private bindFire(): void {
    this.fireBtn.addEventListener('pointerdown', (e) => {
      if (this.firePointerId !== -1) return;
      e.preventDefault();
      if (!this.isPlaying() || this.isModalOpen()) return;
      this.firePointerId = e.pointerId;
      this.fireBtn.setPointerCapture(e.pointerId);
      this.fireBtn.classList.add('touch-active');
      this.input.setTouchFiring(true);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.firePointerId) return;
      this.firePointerId = -1;
      this.fireBtn.classList.remove('touch-active');
      this.input.setTouchFiring(false);
    };
    this.fireBtn.addEventListener('pointerup', end);
    this.fireBtn.addEventListener('pointercancel', end);
  }
}
