// Self-check: render() khong chay moi khung o menu/pause (audit 6.2).
// - loop() chi goi render() khi PLAYING/GAME_OVER, menuDirty hoac man test mo.
// - resizeCanvas() danh menuDirty de ve lai 1 khung dung kich thuoc moi.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_render_idle.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');

assert.ok(gameSrc.includes('private menuDirty = true;'), 'thieu field menuDirty');
assert.ok(
  gameSrc.includes('if (this.testScreen.isOpen || this.state === GameState.PLAYING || this.state === GameState.GAME_OVER || this.menuDirty) {'),
  'loop() phai chi render khi PLAYING/GAME_OVER, menuDirty hoac man test mo',
);
assert.ok(
  gameSrc.includes('if (this.state === GameState.MENU || this.state === GameState.PAUSED) this.menuDirty = true;'),
  'chuyen sang MENU/PAUSED phai danh menuDirty',
);

console.log('render_idle OK');
