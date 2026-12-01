// H8 4.2 (rebase M9): minimap arena da xoa han cung renderMinimap — khong
// con nen #2e3d5c / tuong 2px nao trong ui.ts nua. Khoa: renderMinimap va
// mau arena khong con; minimap song do game.ts renderMiniMap ve vao
// #minimapCanvas (D1 H4).
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
const ui = readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
assert.ok(!ui.includes('renderMinimap'), 'ui.ts: renderMinimap arena phai da xoa (M9)');
assert.ok(!ui.includes('#2e3d5c'), 'ui.ts: nen minimap arena #2e3d5c phai da xoa cung renderMinimap (M9)');
assert.ok(game.includes("document.getElementById('minimapCanvas')"), 'game.ts: minimap song phai ve vao #minimapCanvas (D1 H4)');
console.log('h8_minimap OK');
