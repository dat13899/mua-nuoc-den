// Self-check: nuoc P1 SpriteCook — ramp 10 mau + khong literal nuoc ngoai ramp.
// - WATER_RAMP du 10 mau, WATER_RAMP_BLACK du 6 mau (ho den), WET_SHINE_HEX rieng.
// - rebuildWater (src/delta_world.ts) doc moi tone tu ramp (tone(R[i]/WATER_RAMP[i])),
//   khong con pack(r,g,b,a) literal nao, khong hex literal nao (sau khi bo comment).
// - Truong khoang cach bo (shoreDist/shoreDir, bake 1 lan) + dai sang troi
//   (waterTargetSky*) duoc dung trong rebuildWater; WET_SHINE la ngoai le duy
//   nhat duoc phep (mau bun, khong phai tone nuoc — quyet dinh P1, xem style_ref.ts).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_sprite_cook_water.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const refSrc = fs.readFileSync(root + 'src/style_ref.ts', 'utf8');
const deltaSrc = fs.readFileSync(root + 'src/delta_world.ts', 'utf8');

function rampEntries(src: string, name: string): string[] {
  const start = src.indexOf(`export const ${name} = [`);
  assert.ok(start >= 0, `khong tim thay ${name}`);
  const end = src.indexOf('] as const;', start);
  assert.ok(end > start, `${name} khong dong dung dinh dang`);
  const body = src.slice(start, end);
  return [...body.matchAll(/#[0-9a-f]{6}/g)].map((m) => m[0]);
}

const ramp = rampEntries(refSrc, 'WATER_RAMP');
assert.equal(ramp.length, 10, `WATER_RAMP phai du 10 mau, thay ${ramp.length}: ${ramp.join(', ')}`);
assert.equal(new Set(ramp).size, 10, 'WATER_RAMP khong duoc trung mau');
const blackRamp = rampEntries(refSrc, 'WATER_RAMP_BLACK');
assert.equal(blackRamp.length, 6, `WATER_RAMP_BLACK phai du 6 mau, thay ${blackRamp.length}`);
assert.ok(refSrc.includes(`export const WET_SHINE_HEX = '#786e5a'`), 'thieu WET_SHINE_HEX #786e5a (ngoai le bun uot P1)');

// Cat than rebuildWater (tu khai bao ham toi truong waterTargetLine ngay sau no).
const start = deltaSrc.indexOf('private rebuildWater(');
assert.ok(start >= 0, 'khong tim thay rebuildWater');
const end = deltaSrc.indexOf('private waterTargetLine', start);
assert.ok(end > start, 'khong tim thay cuoi rebuildWater');
const body = deltaSrc.slice(start, end);
const code = body
  .replace(/\/\/.*$/gm, '')
  .replace(/\/\*[\s\S]*?\*\//g, '');

// Khong literal nuoc: khong pack(r,g,b,a) so, khong hex nao trong code.
assert.ok(!/pack\s*\(\s*\d/.test(code), 'rebuildWater con pack() literal so — phai doc tu WATER_RAMP');
assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(code), 'rebuildWater con hex literal — phai doc tu WATER_RAMP');

// Moi tone phai doc tu ramp: FOAM..ABYSS tu R[0..5], WET/DAMP/SKY tu WATER_RAMP[7..9].
for (let i = 0; i <= 5; i++) assert.ok(code.includes(`R[${i}]`), `rebuildWater thieu tone R[${i}]`);
for (const i of [7, 8, 9]) assert.ok(code.includes(`WATER_RAMP[${i}]`), `rebuildWater thieu tone WATER_RAMP[${i}]`);
assert.ok(code.includes('WATER_RAMP_BLACK'), 'rebuildWater thieu WATER_RAMP_BLACK (ho den)');
assert.ok(code.includes('WET_SHINE_HEX'), 'rebuildWater thieu WET_SHINE_HEX (ngoai le bun uot duy nhat)');
assert.ok(code.includes("from './style_ref'") || deltaSrc.includes("from './style_ref'"), 'delta_world.ts phai import ramp tu ./style_ref');

// Truong khoang cach bo + dai sang phai duoc dung trong rebuildWater.
assert.ok(code.includes('shoreDist'), 'rebuildWater chua doc shoreDist (dai sau theo bo)');
assert.ok(code.includes('shoreDir'), 'rebuildWater chua doc shoreDir (dai sang theo huong)');
assert.ok(code.includes('waterTargetSky'), 'rebuildWater chua doc waterTargetSky (dai sang troi)');
assert.ok(deltaSrc.includes('private buildShoreFields('), 'thieu buildShoreFields (bake 1 lan cung waterElev)');
for (const c of ['SHORE_REF_LINE', 'SHORE_DIST_CAP', 'SHORE_DIR_CAP']) {
  assert.ok(deltaSrc.includes(c), `thieu hang so ${c}`);
}
// Dai sang doi theo gio: setTime phai tinh key + huong.
assert.ok(deltaSrc.includes('waterSkyKey'), 'setTime chua tinh waterSkyKey (dai sang doi theo gio)');
assert.ok(deltaSrc.includes('waterSkyDirty'), 'thieu co waterSkyDirty de rebuild khi huong nang doi');

console.log(
  `check_sprite_cook_water: OK (WATER_RAMP ${ramp.length} mau, BLACK ${blackRamp.length} mau, ` +
    `rebuildWater 0 literal, tone R[0..5] + WATER_RAMP[7..9] + WET_SHINE_HEX)`,
);
