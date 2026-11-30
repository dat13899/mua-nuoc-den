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

console.log('touch_controls OK');
