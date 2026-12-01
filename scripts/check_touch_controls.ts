// Self-check: audit 7.1 (dieu khien cam ung) + 7.2 (chan cu chi cham trinh duyet).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_touch_controls.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const touchSrc = fs.readFileSync(root + 'src/touch_controls.ts', 'utf8');
const inputSrc = fs.readFileSync(root + 'src/input.ts', 'utf8');
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const cssSrc = fs.readFileSync(root + 'src/style.css', 'utf8');
const htmlSrc = fs.readFileSync(root + 'index.html', 'utf8');

// 7.1: module dieu khien cam ung ton tai va du thanh phan
assert.ok(touchSrc.includes('export class TouchControls'), 'touch_controls phai export TouchControls');
assert.ok(touchSrc.includes("matchMedia('(pointer: coarse)')"), 'phai phat hien pointer coarse');
assert.ok(touchSrc.includes("'ontouchstart' in window"), 'phai phat hien ontouchstart');
assert.ok(touchSrc.includes('bindJoystick'), 'phai co joystick ao');
assert.ok(touchSrc.includes('bindAim'), 'phai co vung keo ngam');
assert.ok(touchSrc.includes('bindFire'), 'phai co nut ban giu');
for (const key of ['build', 'shop', 'folk', 'pause']) {
  assert.ok(touchSrc.includes(`key: '${key}'`), `cum nut cham ben thieu ${key}`);
}
for (const key of ['interact', 'reload', 'dash']) {
  assert.ok(touchSrc.includes(`'${key}'`), `cum nut cham thieu ${key}`);
}
assert.ok(touchSrc.includes('setPointerCapture'), 'joystick/ban phai giu pointer capture khi keo');
assert.ok(touchSrc.includes('window.innerWidth * 0.45'), 'vung ngam chi o nua phai man hinh');

// 7.1: InputManager co API touch, map vao cac co consume* san co
for (const m of ['setTouchMove(', 'setTouchAim(', 'setTouchFiring(', 'pressTouchInteract(', 'pressTouchBuildToggle(', 'pressTouchShopToggle(', 'pressTouchFolkToggle(', 'pressTouchPauseToggle(', 'pressTouchReload(', 'pressTouchDash(']) {
  assert.ok(inputSrc.includes(m), `InputManager thieu ${m}`);
}
assert.ok(inputSrc.includes('if (this.touchMoveX !== 0 || this.touchMoveY !== 0)'), 'getMovementVector phai uu tien joystick ao');

// 7.1: Game noi TouchControls va cap nhat moi khung
assert.ok(gameSrc.includes("import { TouchControls } from './touch_controls';"), 'game.ts phai import TouchControls');
assert.ok(gameSrc.includes('new TouchControls('), 'game.ts phai khoi tao TouchControls');
assert.ok(gameSrc.includes('this.touchControls.update();'), 'loop phai goi touchControls.update() moi khung');

// 7.1 + 7.2: CSS dieu khien cam ung + chan cu chi
assert.ok(cssSrc.includes('#touchControls.touch-visible'), 'CSS phai co lop hien dieu khien cam ung');
assert.ok(cssSrc.includes('.touch-joy'), 'CSS phai co joystick ao');
assert.ok(cssSrc.includes('.touch-fire'), 'CSS phai co nut ban');
assert.ok(cssSrc.includes('#gameCanvas {\n  display: block;\n  width: 100%;\n  height: 100%;\n  /* Audit 7.2: cham keo tren canvas la dieu khien game, khong phai cuon/zoom trang */\n  touch-action: none;'), 'canvas phai co touch-action none (7.2)');
assert.ok(cssSrc.includes('overscroll-behavior: none;'), 'stage phai chan overscroll (7.2)');

// 7.2: viewport chan zoom/cuon bang ngon tay
assert.ok(htmlSrc.includes('maximum-scale=1, user-scalable=no, viewport-fit=cover'), 'meta viewport phai chan zoom (7.2)');

// 7.3: breakpoint dien thoai <=480px
assert.ok(cssSrc.includes('@media (max-width: 480px)'), 'CSS phai co breakpoint 480px (7.3)');
assert.ok(cssSrc.includes(".icon-btn { min-width: 44px; min-block-size: 44px;"), 'icon-btn phai dat 44px o <=480px (7.3)');
assert.ok(cssSrc.includes('flex-wrap: nowrap;'), 'dock sung phai 1 hang khong wrap o <=480px (7.3)');
assert.ok(cssSrc.includes('overflow-x: auto;'), 'dock sung phai cuon ngang o <=480px (7.3)');
assert.ok(cssSrc.includes('#minimapCanvas { width: 96px; height: 72px; }'), 'minimap phai nho lai o <=480px (7.3)');

// 7.4: goi y xoay ngang khi portrait tren cam ung
assert.ok(htmlSrc.includes('id="rotateHint"'), 'index.html phai co banner xoay ngang (7.4)');
assert.ok(htmlSrc.includes('id="rotateHintClose"'), 'banner xoay ngang phai co nut tat (7.4)');
const uiSrc = fs.readFileSync(root + 'src/ui.ts', 'utf8');
assert.ok(uiSrc.includes('bindRotateHint'), 'ui.ts phai bind banner xoay ngang (7.4)');
assert.ok(uiSrc.includes("sessionStorage.getItem('rotateHintDismissed')"), 'banner xoay ngang chi hien 1 lan moi phien (7.4)');
assert.ok(cssSrc.includes('@media (orientation: portrait) and (pointer: coarse)'), 'banner xoay ngang chi hien khi portrait + cam ung (7.4)');

// Audit 5.3: nut "?" mo bang phim tat tren cam ung (goc duoi-trai).
assert.ok(touchSrc.includes('touch-act-help'), '5.3: touch_controls thieu nut ? (touch-act-help)');
// Audit2 1.8: nut ? gio gom 2 dong (? + nhan PHIM) thay vi textContent '?'.
assert.ok(touchSrc.includes('touch-help-q'), '5.3: nut giup phai ghi dau ? (span touch-help-q)');
assert.ok(touchSrc.includes('Bảng phím tắt [H]'), '5.3: nut ? phai ghi title Bang phim tat [H]');
assert.ok(touchSrc.includes('onHelp'), '5.3: TouchControls phai nhan callback onHelp');
assert.ok(touchSrc.includes('this.onHelp?.()'), '5.3: bam nut ? phai goi onHelp');
assert.ok(gameSrc.includes('() => this.ui.toggleControlsHelp()'), '5.3: game phai noi nut ? vao ui.toggleControlsHelp()');
assert.ok(cssSrc.includes('.touch-side .touch-btn.touch-act-help'), '5.3: CSS thieu kieu nut ?');

// Audit2 1.1+1.3+1.4: layout HUD rieng cho landscape lun (cao <=500px).
assert.ok(cssSrc.includes('@media (max-height: 500px) and (orientation: landscape)'), '1.1: CSS thieu media query landscape lun');
assert.ok(cssSrc.includes('.minimap-frame { display: none; }'), '1.1: landscape lun phai an minimap DOM');
assert.ok(cssSrc.includes('.vitals-panel .op-identity,'), '1.1: landscape lun phai thu gon vitals (an op-identity)');
assert.ok(cssSrc.includes('.score-subline { display: none; }'), '1.1: landscape lun phai thu gon diem con 1 dong');
assert.ok(cssSrc.includes("body.touch-on .hud-bottom { padding-left: 210px; padding-right: 104px; }"), '1.1: hang dock phai chừa cho joystick + nut BAN + dai nguyen lieu khi co cam ung');
assert.ok(cssSrc.includes('.gear-panel .ammo-readout { display: none; }'), '1.1: gear phai an ammo-readout o landscape lun');
assert.ok(touchSrc.includes("document.body.classList.toggle('touch-on', show)"), '1.1: TouchControls phai danh dau body.touch-on khi hien');
assert.ok(cssSrc.includes('.touch-joy { left: 12px; bottom: 12px; }'), '1.3: joystick landscape phai ve goc trai-duoi (bottom 12px)');
assert.ok(cssSrc.includes('.touch-side { left: auto; right: 12px; top: 64px; bottom: auto; flex-direction: row; }'), '1.4: cum nut phu landscape phai len hang ngang duoi toolbar');
assert.ok(cssSrc.includes('body.river-hud .center-stack { max-width: 340px; }'), '1.4: panel muc tieu map song khong duoc chia ra duoi cum nut phu o landscape');

// Audit2 1.2: portrait — cum nut cham xuong duoi joystick, the chuong thu
// gon + tu an sau 2,2s. (Fix text: goi y xoay ngang doi tu goc phai-duoi
// sang giua-day tren dock — vi tri cu van de len cum nut cham E/BAN.)
assert.ok(cssSrc.includes('bottom: 80px;'), '1.2: cum nut cham portrait phai xuong duoi joystick (bottom 80px)');
assert.ok(cssSrc.includes("bottom: 96px;\n    translate: -50% 0;\n    width: auto;\n    max-width: min(320px, calc(100vw - 24px));"), '1.2 (Fix text): goi y xoay ngang phai o giua-day tren dock (khong de nut cham)');
assert.ok(cssSrc.includes('.chapter-card-title { font-size: 28px; }'), '1.2: the chuong portrait phai thu gon tieu de 28px');
assert.ok(uiSrc.includes('Math.min(durationMs, 2200)'), '1.2: the chuong portrait phai tu an sau 2,2s');
assert.ok(cssSrc.includes('.hud-bottom { flex-wrap: nowrap; }'), '1.2: dock + gear portrait phai 1 hang (khong wrap xuong duoi roi cat o mep)');

// Audit2 1.8: nut "?" cam ung co nhan PHIM nho duoi dau "?" (khong lan trong cum).
assert.ok(touchSrc.includes('touch-help-lbl'), '1.8: nut ? phai co nhan PHIM');
assert.ok(touchSrc.includes('<span class="touch-help-q">?</span><span class="touch-help-lbl">PHÍM</span>'), '1.8: nut ? gom 2 dong ? + PHIM');
assert.ok(cssSrc.includes('.touch-side .touch-btn.touch-act-help .touch-help-lbl'), '1.8: CSS phai co kieu cho nhan PHIM');

console.log('touch_controls OK');
