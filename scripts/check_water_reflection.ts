// Self-check: phan chieu nuoc gioi han chi phi (audit 6.4).
// - Chi phan chieu toi da 8 den / 8 cua so gan nguoi choi nhat.
// - Luot soft tat o zoom 405 (virtH > 324).
// - renderLightReflections bo hang (% 3) truoc khi goi depthAt.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_water_reflection.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const waterSrc = fs.readFileSync(root + 'src/water_renderer.ts', 'utf8');
const deltaSrc = fs.readFileSync(root + 'src/delta_world.ts', 'utf8');

assert.ok(gameSrc.includes('.slice(0, 8);'), 'phan chieu phai cap 8 den gan nhat (slice 0, 8)');
assert.ok(
  gameSrc.includes('reflGates.softReflections && virtH <= 324'),
  'luot soft phai tat o zoom 405 (virtH > 324)',
);

// Cat than renderLightReflections, kiem tra thu tu: bo hang truoc depthAt.
const start = deltaSrc.indexOf('renderLightReflections(');
assert.ok(start >= 0, 'khong tim thay renderLightReflections');
const body = deltaSrc.slice(start, start + 1500);
const skipIdx = body.indexOf('% 3 === 0) continue;');
const depthIdx = body.indexOf('this.depthAt(l.x, wy)');
assert.ok(skipIdx >= 0 && depthIdx >= 0, 'thieu lenh bo hang hoac depthAt');
assert.ok(skipIdx < depthIdx, 'phai bo hang truoc khi goi depthAt');

// Audit 6.14: zoom 405 (buffer cao > 324) gop 4 hang — nua do phan giai doc,
// khong bo han pass (bong nha san/thuyen van thay duoc).
assert.ok(
  waterSrc.includes('this.buffer.height > 324 ? 4 :'),
  'luot chinh o zoom 405 phai gop 4 hang (nua do phan giai, ~102 drawImage thay vi ~203)',
);

console.log('water_reflection OK');
