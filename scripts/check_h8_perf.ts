// H8 5.1: khoa hieu nang — step phan chieu theo zoom, cache gradient den pin + vignette so.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
const water = readFileSync(new URL('../src/water_renderer.ts', import.meta.url), 'utf8');
const lighting = readFileSync(new URL('../src/lighting.ts', import.meta.url), 'utf8');
const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
// P15 phase 1: literal cu 'maxScreenY >= 405 ? 4 : this.buffer.height > 324 ? 4'
// da loi thoi tu commit Scene 2x (5ebffd2) — code gio nhan SCENE_MUL o ca hai
// ve ('>= 405 * SCENE_MUL ? 8 : this.buffer.height > 324 * SCENE_MUL ? 8 : 4',
// step 8 de giu ~102 goi o zoom 405, xem water_renderer.ts);
// Check theo literal moi, y nghia khong doi: step 4 theo zoom that.
assert.ok(water.includes('maxScreenY >= 405 * SCENE_MUL ? 8 : this.buffer.height > 324 * SCENE_MUL ? 8'), 'water_renderer: step 4 o zoom 405 phai theo zoom that (maxScreenY), khong chi theo buffer.height');
assert.ok(lighting.includes('flashGradFlat') && lighting.includes('flashGradKey'), 'lighting: phai cache gradient den pin (flat + raycast)');
assert.ok(game.includes('fearVignetteGrad') && game.includes('fearVignetteKey'), 'game.ts: phai cache gradient vignette so');
assert.ok(game.includes('ctx.globalAlpha = (f - 0.4) * 1.2'), 'game.ts: vignette so phai dung globalAlpha theo fear');
console.log('h8_perf OK');
