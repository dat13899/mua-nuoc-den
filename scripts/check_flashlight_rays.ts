// Self-check: raycast den pin giam tia o zoom xa (audit 6.5).
// - rayCount = 28 khi camera.virtualHeight >= 405, 42 khi thap hon.
// SCENE_MUL=2 (61f7dfe): nguong nhan SCENE_MUL de giu hanh vi cu
// (virtualHeight nay = 540 o zoom mac dinh, 810 o zoom 405).
// (nearbyWalls da chi tinh 1 lan/khung — renderFlashlightCone chi co 1 diem goi
// trong lighting.render — nen khong can cache them.)
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_flashlight_rays.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const src = fs.readFileSync(root + 'src/lighting.ts', 'utf8');

// P15 phase 1: literal cu '>= 405 ? 28 : 42' da loi thoi tu commit Scene 2x
// (5ebffd2) — code gio la '>= 405 * SCENE_MUL ? 28 : 42' (nguong 810 o
// SCENE_MUL=2); check theo literal moi, y nghia khong doi.
assert.ok(
  src.includes('const rayCount = camera.virtualHeight >= 405 * SCENE_MUL ? 28 : 42;'),
  'rayCount phai la 28 khi viewHeight >= 405, 42 khi thap hon',
);

console.log('flashlight_rays OK');
