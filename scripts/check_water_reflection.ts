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
  gameSrc.includes('reflGates.softReflections && virtH <= 324 * SCENE_MUL'),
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
// P15 phase 1: literal cu 'this.buffer.height > 324 ? 4 :' da loi thoi tu
// commit Scene 2x (5ebffd2). Sau di cu step (xem water_renderer.ts): code
// gio la '> 324 * SCENE_MUL ? 8 : 4' (buffer 810 o zoom 405, nguong 648,
// step 8 de giu ~102 goi); check theo literal moi, y nghia khong doi:
// van gop hang o zoom 405, ~102 drawImage/khung.
assert.ok(
  waterSrc.includes('this.buffer.height > 324 * SCENE_MUL ? 8 :'),
  'luot chinh o zoom 405 phai gop 4 hang (nua do phan giai, ~102 drawImage thay vi ~203)',
);

// P2 (SpriteCook): phan chieu cay — cap 8 cay ven nuoc, cong Thap tat,
// bake lat + nen 0.38 + luong tu 3 tone, hook P8.
const deltaRenderSrc = fs.readFileSync(root + 'src/delta_render.ts', 'utf8');
const terrainSrc = fs.readFileSync(root + 'src/terrain.ts', 'utf8');
assert.ok(gameSrc.includes('const TREE_REFL_MAX = 8;'), 'capture cay phai cap 8 cay (TREE_REFL_MAX = 8)');
assert.ok(gameSrc.includes('.slice(0, TREE_REFL_MAX)'), 'capture cay phai slice theo TREE_REFL_MAX');
assert.ok(
  gameSrc.includes('qualityGates(this.graphicsQuality).softReflections && this.terrain.delta'),
  'capture cay phai tat o Thap (cong softReflections) va chi chay khi co delta song',
);
assert.ok(gameSrc.includes("rctx.globalCompositeOperation = 'darken'"), 'cay chong nhau thi bong toi thang (darken)');
assert.ok(deltaRenderSrc.includes('const TREE_REFL_SQUASH = 0.38;'), 'bong cay phai nen 0.38 (top-down, chot bang mat)');
assert.ok(deltaRenderSrc.includes('export function treeReflectionSprite('), 'thieu treeReflectionSprite bake bong cay');
assert.ok(deltaRenderSrc.includes('quantize3Tone'), 'thieu luong tu 3 tone cho bong cay');
assert.ok(deltaRenderSrc.includes('total * 0.15'), 'luong tu 3 tone phai lay 15% pixel toi nhat lam tone 0');
assert.ok(deltaRenderSrc.includes('lum < 110'), 'luong tu 3 tone phai co nguong <110 cho tone 1');
assert.ok(deltaRenderSrc.includes('const TREE_REFL_CACHE_MAX = 96;'), 'cache sprite bong cay phai co gioi han 96 muc');
assert.ok(terrainSrc.includes('treeReflectionSprite(t.kind, t.id,'), 'renderTreeReflection phai dung sprite bake');
assert.ok(waterSrc.includes('P2 hook cho P8'), 'thieu hook P8 (noi pha rung voi pha gio) trong water_renderer');

console.log('water_reflection OK');
