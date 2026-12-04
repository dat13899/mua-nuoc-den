export class InputManager {
  readonly codes: Set<string> = new Set();

  mouseX: number = 0;
  mouseY: number = 0;
  hasMouseMoved: boolean = false;
  isMouseDown: boolean = false;

  private weaponSwitchRequested: number | null = null;
  private weaponCycleRequested: number = 0;
  private reloadRequested: boolean = false;
  private dashRequested: boolean = false;
  private ultimateRequested: boolean = false;
  private mineRequested: boolean = false;
  private turretRequested: boolean = false;
  private grenadeRequested: boolean = false;
  /** Right mouse button: the machete on river maps, a grenade elsewhere (Game decides) */
  private rightClickRequested: boolean = false;
  private interactRequested: boolean = false;
  private executeRequested: boolean = false;
  private shopToggleRequested: boolean = false;
  private rogueToggleRequested: boolean = false;
  private pauseToggleRequested: boolean = false;
  private skipIntermissionRequested: boolean = false;
  private controlsToggleRequested: boolean = false;
  private buildToggleRequested: boolean = false;
  private folkToggleRequested: boolean = false;
  private drinkRequested: boolean = false;
  private hookRequested: boolean = false;
  private torchRequested: boolean = false;
  private dogRequested: boolean = false;
  /** Y tuong 6: Shift+Y — sai Muc tan cong quai gan nhat */
  private dogAttackRequested: boolean = false;
  private mapRequested = false;
  private markRequested = false;
  private promptCycleRequested = false;
  private skillRequested = -1;
  private clickRequested: boolean = false;

  private canvas: HTMLCanvasElement;
  private isModalOpenCheck: () => boolean;

  constructor(canvas: HTMLCanvasElement, isModalOpenCheck: () => boolean = () => false) {
    this.canvas = canvas;
    this.isModalOpenCheck = isModalOpenCheck;
    this.initListeners();
  }

  private initListeners() {
    window.addEventListener('keydown', (e) => {
      if (this.isModalOpenCheck()) {
        return;
      }

      const code = e.code;
      this.codes.add(code);

      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      if (e.repeat) return;

      if (code === 'Digit1' || code === 'Numpad1') this.weaponSwitchRequested = 0;
      else if (code === 'Digit2' || code === 'Numpad2') this.weaponSwitchRequested = 1;
      else if (code === 'Digit3' || code === 'Numpad3') this.weaponSwitchRequested = 2;
      else if (code === 'Digit4' || code === 'Numpad4') this.weaponSwitchRequested = 3;
      else if (code === 'Digit5' || code === 'Numpad5') this.weaponSwitchRequested = 4;
      else if (code === 'Digit6' || code === 'Numpad6') this.weaponSwitchRequested = 5;
      // Huong C phase 2: phim 1-6 doi giua cac sung DA CO (toi da 6 o);
      // Digit7/8 cu (o sung 7-8 co dinh) da bo.
      else if (code === 'KeyR') this.reloadRequested = true;
      else if (code === 'Space') this.dashRequested = true;
      else if (code === 'KeyF') this.ultimateRequested = true;
      else if (code === 'KeyQ') this.mineRequested = true;
      else if (code === 'KeyT') this.turretRequested = true;
      else if (code === 'KeyG') this.grenadeRequested = true;
      else if (code === 'KeyE') this.interactRequested = true;
      else if (code === 'KeyV') this.executeRequested = true;
      else if (code === 'KeyB') {
        // Audit2 2.13: Shift+B mo man Mo khoa bang Hon; B thuong mo Ghe hang.
        if (e.shiftKey) this.rogueToggleRequested = true;
        else this.shopToggleRequested = true;
      }
      else if (code === 'KeyH') this.controlsToggleRequested = true;
      else if (code === 'KeyC') this.buildToggleRequested = true;
      else if (code === 'KeyI') this.folkToggleRequested = true;
      else if (code === 'KeyX') this.drinkRequested = true;
      else if (code === 'KeyZ') this.hookRequested = true;
      else if (code === 'KeyU') this.torchRequested = true;
      else if (code === 'KeyY') {
        // Y tuong 6: Y = goi Muc o lai/ve day; Shift+Y = sai Muc tan cong.
        // Ca 26 phim chu deu co chuc nang (Q=min, J/K/L=ky nang...) nen
        // lenh cho khong them phim tran moi, dung chung phim cho Y.
        if (e.shiftKey) this.dogAttackRequested = true;
        else this.dogRequested = true;
      }
      else if (code === 'KeyM') this.mapRequested = true;
      else if (code === 'KeyO') this.promptCycleRequested = true;
      else if (code === 'KeyN') this.markRequested = true;
      else if (code === 'KeyJ') this.skillRequested = 0;
      else if (code === 'KeyK') this.skillRequested = 1;
      else if (code === 'KeyL') this.skillRequested = 2;
      else if (code === 'Enter') this.skipIntermissionRequested = true;
      else if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        this.pauseToggleRequested = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.codes.delete(e.code);
    });

    window.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = e.clientX - rect.left;
      this.mouseY = e.clientY - rect.top;
      this.hasMouseMoved = true;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.isModalOpenCheck()) return;
      if (e.button === 0) {
        this.isMouseDown = true;
        this.clickRequested = true;
        this.canvas.focus({ preventScroll: true });
      } else if (e.button === 2) {
        this.rightClickRequested = true;
        this.canvas.focus({ preventScroll: true });
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.isMouseDown = false;
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.isModalOpenCheck()) return;
        e.preventDefault();
        if (Math.abs(e.deltaY) > 0) {
          this.weaponCycleRequested += e.deltaY > 0 ? 1 : -1;
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    window.addEventListener('blur', () => this.clearAll());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clearAll();
    });
  }

  clearAll() {
    this.codes.clear();
    this.isMouseDown = false;
    this.weaponSwitchRequested = null;
    this.weaponCycleRequested = 0;
    this.reloadRequested = false;
    this.dashRequested = false;
    this.ultimateRequested = false;
    this.mineRequested = false;
    this.turretRequested = false;
    this.grenadeRequested = false;
    this.rightClickRequested = false;
    this.interactRequested = false;
    this.shopToggleRequested = false;
    this.rogueToggleRequested = false;
    this.pauseToggleRequested = false;
    this.skipIntermissionRequested = false;
    this.buildToggleRequested = false;
    this.folkToggleRequested = false;
    this.drinkRequested = false;
    this.hookRequested = false;
    this.torchRequested = false;
    this.dogRequested = false;
    this.dogAttackRequested = false;
    this.clickRequested = false;
  }

  /** Man test: phim bam trong luc test (G/N/Esc...) khong ro ra gameplay khi dong. */
  clearPendingRequests(): void {
    this.isMouseDown = false;
    this.weaponSwitchRequested = null;
    this.weaponCycleRequested = 0;
    this.reloadRequested = false;
    this.dashRequested = false;
    this.ultimateRequested = false;
    this.mineRequested = false;
    this.turretRequested = false;
    this.grenadeRequested = false;
    this.rightClickRequested = false;
    this.interactRequested = false;
    this.executeRequested = false;
    this.shopToggleRequested = false;
    this.rogueToggleRequested = false;
    this.pauseToggleRequested = false;
    this.skipIntermissionRequested = false;
    this.controlsToggleRequested = false;
    this.buildToggleRequested = false;
    this.folkToggleRequested = false;
    this.drinkRequested = false;
    this.hookRequested = false;
    this.torchRequested = false;
    this.dogRequested = false;
    this.dogAttackRequested = false;
    this.mapRequested = false;
    this.markRequested = false;
    this.promptCycleRequested = false;
    this.skillRequested = -1;
    this.clickRequested = false;
  }

  /** H5: hotbar DOM bam chuot — dat co giong nhu phim da bam. */
  requestBuildToggle(): void { this.buildToggleRequested = true; }
  requestShopToggle(): void { this.shopToggleRequested = true; }
  requestRogueToggle(): void { this.rogueToggleRequested = true; }
  requestFolkToggle(): void { this.folkToggleRequested = true; }
  requestControlsToggle(): void { this.controlsToggleRequested = true; }
  requestPauseToggle(): void { this.pauseToggleRequested = true; }

  consumeBuildToggle(): boolean {
    const v = this.buildToggleRequested;
    this.buildToggleRequested = false;
    return v;
  }

  /** I: mo bang dan lang (giao viec) */
  consumeFolkToggle(): boolean {
    const v = this.folkToggleRequested;
    this.folkToggleRequested = false;
    return v;
  }

  consumeSkill(): number {
    const v = this.skillRequested;
    this.skillRequested = -1;
    return v;
  }

  consumeMark(): boolean {
    const v = this.markRequested;
    this.markRequested = false;
    return v;
  }

  consumeMap(): boolean {
    const v = this.mapRequested;
    this.mapRequested = false;
    return v;
  }

  /** O: đổi vật tương tác đang được chọn khi nhiều thứ gần nhau */
  consumePromptCycle(): boolean {
    const v = this.promptCycleRequested;
    this.promptCycleRequested = false;
    return v;
  }

  consumeDog(): boolean {
    const v = this.dogRequested;
    this.dogRequested = false;
    return v;
  }

  /** Shift+Y: sai Muc tan cong quai gan nhat */
  consumeDogAttack(): boolean {
    const v = this.dogAttackRequested;
    this.dogAttackRequested = false;
    return v;
  }

  consumeTorch(): boolean {
    const v = this.torchRequested;
    this.torchRequested = false;
    return v;
  }

  consumeHook(): boolean {
    const v = this.hookRequested;
    this.hookRequested = false;
    return v;
  }

  consumeDrink(): boolean {
    const v = this.drinkRequested;
    this.drinkRequested = false;
    return v;
  }

  /** Left button pressed since the last call (edge, not held) */
  consumeClick(): boolean {
    const v = this.clickRequested;
    this.clickRequested = false;
    return v;
  }

  getMovementVector(): { x: number; y: number } {
    let dx = 0;
    let dy = 0;

    if (this.codes.has('KeyW') || this.codes.has('ArrowUp')) dy -= 1;
    if (this.codes.has('KeyS') || this.codes.has('ArrowDown')) dy += 1;
    if (this.codes.has('KeyA') || this.codes.has('ArrowLeft')) dx -= 1;
    if (this.codes.has('KeyD') || this.codes.has('ArrowRight')) dx += 1;

    if (dx !== 0 && dy !== 0) {
      const inv = 1 / Math.SQRT2;
      dx *= inv;
      dy *= inv;
    }

    return { x: dx, y: dy };
  }

  consumeWeaponSwitch(): number | null {
    const val = this.weaponSwitchRequested;
    this.weaponSwitchRequested = null;
    return val;
  }

  consumeWeaponCycle(): number {
    const val = this.weaponCycleRequested;
    this.weaponCycleRequested = 0;
    return val;
  }

  consumeReload(): boolean {
    const val = this.reloadRequested;
    this.reloadRequested = false;
    return val;
  }

  consumeDash(): boolean {
    const val = this.dashRequested;
    this.dashRequested = false;
    return val;
  }

  consumeUltimate(): boolean {
    const val = this.ultimateRequested;
    this.ultimateRequested = false;
    return val;
  }

  consumeMine(): boolean {
    const val = this.mineRequested;
    this.mineRequested = false;
    return val;
  }

  consumeTurret(): boolean {
    const val = this.turretRequested;
    this.turretRequested = false;
    return val;
  }

  consumeRightClick(): boolean {
    const v = this.rightClickRequested;
    this.rightClickRequested = false;
    return v;
  }

  consumeGrenade(): boolean {
    const val = this.grenadeRequested;
    this.grenadeRequested = false;
    return val;
  }

  consumeInteract(): boolean {
    const val = this.interactRequested;
    this.interactRequested = false;
    return val;
  }

  isInteractHeld(): boolean {
    return this.codes.has('KeyE');
  }

  consumeExecute(): boolean {
    const val = this.executeRequested;
    this.executeRequested = false;
    return val;
  }

  consumeShopToggle(): boolean {
    const val = this.shopToggleRequested;
    this.shopToggleRequested = false;
    return val;
  }

  // Audit2 2.13: Shift+B mo man Mo khoa bang Hon.
  consumeRogueToggle(): boolean {
    const val = this.rogueToggleRequested;
    this.rogueToggleRequested = false;
    return val;
  }

  consumePauseToggle(): boolean {
    const val = this.pauseToggleRequested;
    this.pauseToggleRequested = false;
    return val;
  }

  consumeSkipIntermission(): boolean {
    const val = this.skipIntermissionRequested;
    this.skipIntermissionRequested = false;
    return val;
  }

  consumeControlsToggle(): boolean {
    const val = this.controlsToggleRequested;
    this.controlsToggleRequested = false;
    return val;
  }

}
