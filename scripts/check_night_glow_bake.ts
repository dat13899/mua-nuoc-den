// Self-check: halo dem bake san thay cho createRadialGradient moi khung (audit 6.3).
// - sprite_kit.ts phai export haloSprite (cache theo key).
// - zombie/matroi/delta_render/spirit_sprites/torches khong con createRadialGradient.
// - game.ts: den troi bay + cua den long ma dung haloSprite.
// (Vignette 1 lan/khung khi so > 40 o lop HUD thi giu nguyen — khong phai glow theo thuc the.)
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_night_glow_bake.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');

const kit = read('src/sprite_kit.ts');
assert.ok(kit.includes('export function haloSprite('), 'sprite_kit phai export haloSprite');
assert.ok(kit.includes('haloCache'), 'haloSprite phai cache theo key');

for (const p of ['src/zombie.ts', 'src/matroi.ts', 'src/delta_render.ts', 'src/spirit_sprites.ts', 'src/torches.ts']) {
  const s = read(p);
  assert.ok(!s.includes('createRadialGradient'), `${p} khong duoc con createRadialGradient moi khung`);
  assert.ok(s.includes('haloSprite('), `${p} phai dung haloSprite`);
}

const game = read('src/game.ts');
assert.ok(game.includes("haloSprite('sky-lantern'"), 'den troi bay phai dung haloSprite');
assert.ok(game.includes("haloSprite('ghost-door'"), 'cua den long ma phai dung haloSprite');

console.log('night_glow_bake OK');
