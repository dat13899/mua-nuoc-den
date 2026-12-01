// H8 4.2: khoa minimap arena sang hon (audit 3: vung minimap mean 35.4).
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
const ui = readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
assert.ok(ui.includes("ctx.fillStyle = '#2e3d5c';"), 'ui.ts: nen minimap arena phai la #2e3d5c (H8 4.2)');
assert.ok(ui.includes('Math.max(2, w.width * s)'), 'ui.ts: tuong minimap arena phai ve day toi thieu 2px (H8 4.2; D1 H4 viet lai renderMinimap dung ti le dong nhat s + letterbox thay cho sx/sy cu)');
console.log('h8_minimap OK');
