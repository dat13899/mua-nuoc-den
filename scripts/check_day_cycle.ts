// Self-check for DayCycle keyframe interpolation. Run: node scripts/check_day_cycle.ts
import assert from 'node:assert/strict';
import { DayCycle } from '../src/day_cycle.ts';

const d = new DayCycle(100, 0.25);
assert.equal(d.state.darkness, 0, 'noon is fully lit');
d.time01 = 0.75; d.update(0);
assert.ok(Math.abs(d.state.darkness - 0.64) < 1e-9, 'midnight is darkest (audit 3.1: 0.7 -> 0.64)');
assert.ok(d.isNight);
// Wraps from last key back to dawn without NaN, and stays within bounds all day.
for (let i = 0; i < 1000; i++) {
  d.update(0.1);
  const s = d.state;
  for (const v of [s.darkness, s.shadowLength, s.shadowAlpha, s.shadowDirX, s.shadowDirY]) assert.ok(Number.isFinite(v));
  assert.ok(s.darkness >= 0 && s.darkness <= 0.64);
  assert.ok(Math.abs(Math.hypot(s.shadowDirX, s.shadowDirY) - 1) < 1e-9);
  assert.ok(s.shadowDirY > 0, 'shadows lean toward the camera');
}
console.log('day_cycle OK');
