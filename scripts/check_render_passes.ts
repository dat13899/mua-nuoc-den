// Self-check: lat tach dau tien cua audit 10.2 — khoi glow dem nam trong
// src/render_passes.ts, Game.render() chi goi pass (khong con khoi inline).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_render_passes.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const passSrc = fs.readFileSync(root + 'src/render_passes.ts', 'utf8');
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');

assert.ok(passSrc.includes('export function renderNightGlows('), 'render_passes phai export renderNightGlows');
assert.ok(passSrc.includes('renderFireflies(ctx, vLeft, vTop, vW, vH, d.runClock'), 'pass phai ve dom dom');
assert.ok(passSrc.includes('z.renderNightGlow(ctx, d.assets, d.player, d.bloodMoon)'), 'pass phai ve rim-light quai');
assert.ok(gameSrc.includes('renderNightGlows(ctx, vLeft, vTop, vW, vH, {'), 'Game.render() phai goi renderNightGlows');
assert.ok(
  !gameSrc.includes('drowned with a silver purse at the belt glint in the dark'),
  'khoi glow dem inline phai duoc chuyen het sang render_passes.ts',
);

console.log('render_passes OK');
