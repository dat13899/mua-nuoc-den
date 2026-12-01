// H8 5.1: khoa hieu nang — step phan chieu theo zoom, cache gradient den pin + vignette so.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
const water = readFileSync(new URL('../src/water_renderer.ts', import.meta.url), 'utf8');
const lighting = readFileSync(new URL('../src/lighting.ts', import.meta.url), 'utf8');
const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
assert.ok(water.includes('maxScreenY >= 405 ? 4 : this.buffer.height > 324 ? 4'), 'water_renderer: step 4 o zoom 405 phai theo zoom that (maxScreenY), khong chi theo buffer.height');
assert.ok(lighting.includes('flashGradFlat') && lighting.includes('flashGradKey'), 'lighting: phai cache gradient den pin (flat + raycast)');
assert.ok(game.includes('fearVignetteGrad') && game.includes('fearVignetteKey'), 'game.ts: phai cache gradient vignette so');
assert.ok(game.includes('ctx.globalAlpha = (f - 0.4) * 1.2'), 'game.ts: vignette so phai dung globalAlpha theo fear');
console.log('h8_perf OK');
