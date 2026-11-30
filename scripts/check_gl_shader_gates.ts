// Self-check: cua tat hieu nang shader hau ky (audit 6.1).
// - Bloom: 8 tap sampleBright phai nam trong if (u_bloom > 0.01) — o Thap bloom=0
//   thi khong ton 8 texture tap/pixel vo ich.
// - Suong FBM: khoi fbm2 phai co dieu kien u_fog > 0.5 (map song luon co
//   u_fogDensity >= 0.1 nen dieu kien cu khong bao gio tat, ke ca Thap).
// - Game.applySettings phai gan fogEnabled = (quality !== 'THAP').
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_gl_shader_gates.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const glSrc = fs.readFileSync(root + 'src/gl_compositor.ts', 'utf8');
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');

assert.ok(glSrc.includes('uniform float u_fog;'), 'thieu uniform u_fog');
assert.ok(glSrc.includes('if (u_bloom > 0.01) {'), 'bloom phai boc trong if (u_bloom > 0.01)');
assert.ok(glSrc.includes('if (u_fog > 0.5 && u_fogDensity > 0.005) {'), 'suong FBM phai co dieu kien u_fog > 0.5');
assert.ok(
  glSrc.includes('gl.uniform1f(this.uFogLoc, this.fogEnabled ? 1 : 0);'),
  'compositeAndPresent phai set uniform u_fog tu fogEnabled',
);
assert.ok(
  gameSrc.includes("this.glCompositor.fogEnabled = s.graphicsQuality !== 'THAP';"),
  'applySettings phai tat fogEnabled o muc Thap',
);

console.log('gl_shader_gates OK');
