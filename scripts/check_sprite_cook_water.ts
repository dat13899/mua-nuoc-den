// Self-check: nuoc P1 SpriteCook — ramp 10 mau + khong literal nuoc ngoai ramp.
// - WATER_RAMP du 10 mau, WATER_RAMP_BLACK du 6 mau (ho den), WET_SHINE_HEX rieng.
// - rebuildWater (src/delta_world.ts) doc moi tone tu ramp (tone(R[i]/WATER_RAMP[i])),
//   khong con pack(r,g,b,a) literal nao, khong hex literal nao (sau khi bo comment).
// - Truong khoang cach bo (shoreDist/shoreDir, bake 1 lan) + dai sang troi
//   (waterTargetSky*) duoc dung trong rebuildWater; WET_SHINE la ngoai le duy
//   nhat duoc phep (mau bun, khong phai tone nuoc — quyet dinh P1, xem style_ref.ts).
// - P3 (bo): lapDist bake 1 lan trong buildShoreFields (closing 5x5, cap
//   LAP_DIST_CAP), chi doc trong renderWater (khong tinh moi khung);
//   nuoc nong RIVER_SHALLOW = WATER_RAMP[6] (tone 7 dem 1-based);
//   song liem lapOuter + lapPhase2; duong tiep xuc contactCol/contactSeg;
//   muc nuoc: nguong dai am (wetShineD/wetD/dampD/dampDryD) ti le tide01
//   trong rebuildWater.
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

// P3: mask bo bake 1 lan luc sinh map (khong tinh moi khung).
// - lapDist: khoang cach toi bo da closing 5x5, bake trong buildShoreFields
//   (cap LAP_DIST_CAP), chi doc trong renderWater qua lapD; accessor lapDistAt.
const shoreStart = deltaSrc.indexOf('private buildShoreFields(');
assert.ok(shoreStart >= 0, 'khong tim thay buildShoreFields');
const shoreEnd = deltaSrc.indexOf('lapDistAt(', shoreStart);
assert.ok(shoreEnd > shoreStart, 'khong tim thay cuoi buildShoreFields');
const shoreBody = deltaSrc.slice(shoreStart, shoreEnd);
assert.ok(shoreBody.includes('lapDist'), 'buildShoreFields chua bake lapDist (closing 5x5)');
assert.ok(shoreBody.includes('this.lapDist = lap'), 'buildShoreFields chua gan this.lapDist');
assert.ok(deltaSrc.includes('LAP_DIST_CAP'), 'thieu LAP_DIST_CAP (cap lapDist)');
assert.ok(deltaSrc.includes('lapDistAt('), 'thieu lapDistAt (accessor lapDist)');
assert.equal(
  (deltaSrc.match(/this\.lapDist =/g) || []).length,
  1,
  'lapDist chi duoc gan 1 lan trong buildShoreFields — khong tinh moi khung',
);
assert.ok(deltaSrc.includes('const lapD = this.lapDist'), 'renderWater chua doc lapDist (dai song liem)');
// - Nuoc nong: RIVER_SHALLOW doc WATER_RAMP[6] (tone 7 dem 1-based, xanh la).
assert.ok(code.includes('WATER_RAMP[6]'), 'rebuildWater thieu WATER_RAMP[6] (nuoc nong xanh la, tone 7)');
assert.ok(code.includes('RIVER_SHALLOW'), 'rebuildWater thieu RIVER_SHALLOW (nuoc nong ven bo)');
// - Song liem: dai do sau hien tai mo rong theo lapOuter, nhip lapPhase2.
assert.ok(deltaSrc.includes('lapOuter'), 'renderWater thieu lapOuter (dai song liem nho ra)');
assert.ok(deltaSrc.includes('lapPhase2'), 'renderWater thieu lapPhase2 (nhip song liem 5 s)');
// - Duong tiep xuc: mau bot + doan dut doan ben/duoi vat trong nuoc.
assert.ok(deltaSrc.includes('contactCol'), 'renderWater thieu contactCol (duong tiep xuc)');
assert.ok(deltaSrc.includes('contactSeg'), 'renderWater thieu contactSeg (doan sang ben/duoi)');
// - Muc nuoc: nguong dai am trong rebuildWater ti le tide01.
assert.ok(code.includes('tide01'), 'rebuildWater thieu tide01 (dai am ti le trieu)');
for (const v of ['wetShineD', 'wetD', 'dampD', 'dampDryD']) {
  assert.ok(code.includes(v), `rebuildWater thieu nguong ${v} (dai am ti le tide01)`);
}

// P4: vong gop 5 khung + lap lanh GLINT (<= 3 sang cung luc trung binh).
// - Vong: RING_FRAME_COUNT = 5, song 1 s (RING_LIFE_S), 2 khung cuoi chi giu
//   cung tren/duoi (vong vo dan); Splash tach 2 loai rain/ring, addRing dung
//   chung cho mua + la dap nuoc.
const weatherSrc = fs.readFileSync(root + 'src/weather.ts', 'utf8');
assert.ok(weatherSrc.includes('export const RING_FRAME_COUNT = 5'), 'P4: thieu RING_FRAME_COUNT = 5 (vong gop 5 khung)');
assert.ok(weatherSrc.includes('export const RING_LIFE_S = 1'), 'P4: thieu RING_LIFE_S = 1 (vong song 1 s)');
assert.ok(weatherSrc.includes('export function getRingFrameSprite(frame: number)'), 'P4: thieu getRingFrameSprite (5 khung bake san)');
assert.ok(weatherSrc.includes("kind: 'rain' | 'ring'"), 'P4: Splash chua tach 2 loai rain/ring');
assert.ok(weatherSrc.includes('addRing(x: number, y: number)'), 'P4: thieu Weather.addRing (la dap nuoc / mua -> vong)');
const ringFn = weatherSrc.slice(weatherSrc.indexOf('export function getRingFrameSprite'));
assert.ok(ringFn.includes('if (f < 3)'), 'P4: getRingFrameSprite chua phan biet khung kin (f<3) / khung vo (f>=3)');
assert.ok(ringFn.includes('const W = [4, 8, 12, 16, 20][f]'), 'P4: vong chua no tu 4 px len 20 px');
assert.ok(ringFn.includes('const H = [3, 4, 5, 6, 7][f]'), 'P4: vong chua cao dan len 7 px');
// - Lap lanh: 1 diem co dinh/o (hash, khong random moi khung), chu ky 5 s,
//   sang 0,6 s -> ti le sang 0,12; 20 diem -> trung binh 2,4 sang cung luc.
assert.ok(deltaSrc.includes('const GLINT_CELL_W = 256'), 'P4: thieu GLINT_CELL_W = 256');
assert.ok(deltaSrc.includes('const GLINT_CELL_H = 160'), 'P4: thieu GLINT_CELL_H = 160');
function glintNum(name: string): number {
  const m = deltaSrc.match(new RegExp(`const ${name} = ([0-9.]+);`));
  assert.ok(m, `P4: khong tim thay ${name}`);
  return parseFloat(m![1]);
}
const glintCycle = glintNum('GLINT_CYCLE_S');
const glintLife = glintNum('GLINT_LIFE_S');
assert.equal(glintCycle, 5, `P4: GLINT_CYCLE_S phai la 5 s, thay ${glintCycle}`);
assert.equal(glintLife, 0.6, `P4: GLINT_LIFE_S phai la 0,6 s, thay ${glintLife}`);
const glintLitAvg = 20 * (glintLife / glintCycle);
assert.ok(glintLitAvg <= 3, `P4: lap lanh trung binh ${glintLitAvg} sang cung luc, vuot muc <= 3`);
assert.ok(deltaSrc.includes('GLINT'), 'P4: renderWater chua dung bang GLINT (thay shimmer ngau nhien)');
assert.ok(!deltaSrc.includes('#5f9a98') && !deltaSrc.includes('#d4ecd8'), 'P4: renderWater con literal shimmer cu (#5f9a98/#d4ecd8) — phai gom ve ramp');

console.log(
  `check_sprite_cook_water: OK (WATER_RAMP ${ramp.length} mau, BLACK ${blackRamp.length} mau, ` +
    `rebuildWater 0 literal, tone R[0..5] + WATER_RAMP[7..9] + WET_SHINE_HEX, ` +
    `P3: lapDist bake 1 lan, RIVER_SHALLOW R[6], lapOuter/contactSeg, dai am ti le tide01, ` +
    `P4: vong 5 khung RING_LIFE_S=1, GLINT ${glintLife}/${glintCycle} s -> trung binh ${glintLitAvg} sang/20 diem)`,
);
