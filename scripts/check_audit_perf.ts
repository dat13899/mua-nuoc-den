// Self-check: dan co broadphase theo bbox doan dan (audit 6.6).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_audit_perf.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const game = fs.readFileSync(root + 'src/game.ts', 'utf8');

assert.ok(
  game.includes('const segMinX = Math.min(b.prevX, b.x);'),
  'updateBullets phai tinh bbox doan dan (segMinX) 1 lan/vien',
);
assert.ok(
  game.includes('if (wall.x > segMaxX || wall.x + wall.width < segMinX'),
  'vong walls phai loc bbox truoc khi segmentIntersectsRect',
);
assert.ok(
  game.includes('if (bar.x > segMaxX || bar.x + bar.width < segMinX'),
  'vong barricades phai loc bbox truoc khi segmentIntersectsRect',
);
assert.ok(
  game.includes('if (car.x > segMaxX || car.x + car.width < segMinX'),
  'vong carWrecks phai loc bbox truoc khi segmentIntersectsRect',
);
assert.ok(
  game.includes('if (barrel.x + br < segMinX || barrel.x - br > segMaxX'),
  'vong barrels phai loc bbox truoc khi segmentIntersectsCircle',
);
assert.ok(
  game.includes('Math.abs(t.x - midX) <= segHalfLen + 12'),
  '.find den phai loc khoang cach truoc khi segmentIntersectsCircle',
);

console.log('audit_perf 6.6 OK');
