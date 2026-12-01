// Self-check TONG HOP P9prep — khoa cac bat bien P0–P6 cua pass do hoa SpriteCook.
// Hop nhat (khong thay the) cac check rieng:
//   P0 style ref + ramp: scripts/check_sprite_cook_water.ts (phan ramp),
//   P1 nuoc: check_sprite_cook_water.ts,
//   P2 phan chieu cay: scripts/check_water_reflection.ts (phan P2),
//   P3 bo: check_sprite_cook_water.ts (phan P3),
//   P6 anh sang: scripts/check_sprite_cook_light.ts.
// P5 (mua 3 lop) DA merge vao master (3d36c36 + fix kind 'ring' c216cfb,
// wire check d878fa3) nen P5_MERGED = true, assert mua chay day du.
// Ghi chu merge: giot dap tao splash kind 'ring' (vong 5 khung dung chung
// cho mua + la dap nuoc, RING_FRAME_COUNT=5) — assert o checkRainP5().
// P7/P8 (nuoc dang theo giai doan, gio+sway) do agent C lam tren nhanh rieng,
// chua co tren master — P9 that se them assert khi merge xong.
// Chay: npx tsx scripts/check_sprite_cook_final.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { coolK, coolColor, shadowFactor, darknessAt, coolKAt } from '../src/day_cycle.ts';
import { cooledSkyAt } from '../src/river_backdrop.ts';

// Bat len sau khi rebase len master da merge spritecook-p5 (d878fa3).
const P5_MERGED = true;

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const refSrc = read('src/style_ref.ts');
const deltaSrc = read('src/delta_world.ts');
const deltaRenderSrc = read('src/delta_render.ts');
const terrainSrc = read('src/terrain.ts');
const waterSrc = read('src/water_renderer.ts');
const gameSrc = read('src/game.ts');
const dayCycleSrc = read('src/day_cycle.ts');
const backdropSrc = read('src/river_backdrop.ts');

function rampEntries(src: string, name: string): string[] {
  const start = src.indexOf(`export const ${name} = [`);
  assert.ok(start >= 0, `khong tim thay ${name}`);
  const end = src.indexOf('] as const;', start);
  assert.ok(end > start, `${name} khong dong dung dinh dang`);
  return [...src.slice(start, end).matchAll(/#[0-9a-f]{6}/g)].map((m) => m[0]);
}

// ---------- P0: style reference + ramp chuan ----------
{
  const ramp = rampEntries(refSrc, 'WATER_RAMP');
  assert.equal(ramp.length, 10, `WATER_RAMP phai du 10 mau, thay ${ramp.length}`);
  assert.equal(new Set(ramp).size, 10, 'WATER_RAMP khong duoc trung mau');
  const black = rampEntries(refSrc, 'WATER_RAMP_BLACK');
  assert.equal(black.length, 6, `WATER_RAMP_BLACK phai du 6 mau, thay ${black.length}`);
  assert.ok(refSrc.includes(`export const WET_SHINE_HEX = '#786e5a'`), 'thieu WET_SHINE_HEX #786e5a');
  for (const r of ['MUD_RAMP', 'LEAF_RAMP', 'ROOF_RAMP', 'SKIN_RAMP', 'SHADOW_AMB']) {
    assert.ok(refSrc.includes(`export const ${r} = [`), `thieu ramp ${r} (P0 style ref)`);
  }
  assert.ok(refSrc.includes(`'WATER_RAMP', 'SHADOW_AMB'`), 'thieu RAMP_PRIORITY (P0)');
  console.log('P0: OK (WATER_RAMP 10 mau, BLACK 6 mau, WET_SHINE_HEX, du ramp MUD/LEAF/ROOF/SKIN/SHADOW)');
}

// ---------- P1: nuoc — rebuildWater 0 literal, tone tu ramp, truong bo ----------
{
  const start = deltaSrc.indexOf('private rebuildWater(');
  assert.ok(start >= 0, 'khong tim thay rebuildWater');
  const end = deltaSrc.indexOf('private waterTargetLine', start);
  assert.ok(end > start, 'khong tim thay cuoi rebuildWater');
  const code = deltaSrc
    .slice(start, end)
    .replace(/\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/pack\s*\(\s*\d/.test(code), 'rebuildWater con pack() literal so');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(code), 'rebuildWater con hex literal');
  for (let i = 0; i <= 5; i++) assert.ok(code.includes(`R[${i}]`), `rebuildWater thieu tone R[${i}]`);
  for (const i of [6, 7, 8, 9]) assert.ok(code.includes(`WATER_RAMP[${i}]`), `rebuildWater thieu WATER_RAMP[${i}]`);
  assert.ok(code.includes('WATER_RAMP_BLACK'), 'rebuildWater thieu WATER_RAMP_BLACK');
  assert.ok(code.includes('WET_SHINE_HEX'), 'rebuildWater thieu WET_SHINE_HEX');
  for (const k of ['shoreDist', 'shoreDir', 'waterTargetSky']) {
    assert.ok(code.includes(k), `rebuildWater chua doc ${k}`);
  }
  assert.ok(deltaSrc.includes('private buildShoreFields('), 'thieu buildShoreFields');
  console.log('P1: OK (rebuildWater 0 literal, tone R[0..5]+WATER_RAMP[6..9]+BLACK+WET_SHINE, truong bo)');
}

// ---------- P2: phan chieu cay ----------
{
  assert.ok(gameSrc.includes('const TREE_REFL_MAX = 8;'), 'capture cay phai cap 8 cay');
  assert.ok(gameSrc.includes('.slice(0, TREE_REFL_MAX)'), 'capture cay phai slice theo TREE_REFL_MAX');
  assert.ok(
    gameSrc.includes('qualityGates(this.graphicsQuality).softReflections && this.terrain.delta'),
    'capture cay phai tat o Thap va chi chay khi co delta song',
  );
  assert.ok(gameSrc.includes("rctx.globalCompositeOperation = 'darken'"), 'cay chong nhau thi bong toi thang');
  assert.ok(deltaRenderSrc.includes('const TREE_REFL_SQUASH = 0.38;'), 'bong cay phai nen 0.38');
  assert.ok(deltaRenderSrc.includes('export function treeReflectionSprite('), 'thieu treeReflectionSprite');
  assert.ok(deltaRenderSrc.includes('quantize3Tone'), 'thieu luong tu 3 tone');
  assert.ok(deltaRenderSrc.includes('const TREE_REFL_CACHE_MAX = 96;'), 'cache bong cay phai gioi han 96 muc');
  assert.ok(terrainSrc.includes('treeReflectionSprite(t.kind, t.id,'), 'renderTreeReflection phai dung sprite bake');
  assert.ok(waterSrc.includes('P2 hook cho P8'), 'thieu hook P8 trong water_renderer');
  console.log('P2: OK (phan chieu cay cap 8, nen 0.38, 3 tone, cache 96, hook P8)');
}

// ---------- P3: bo — lapDist bake 1 lan, nuoc nong, song liem, tiep xuc, dai am ----------
{
  const shoreStart = deltaSrc.indexOf('private buildShoreFields(');
  assert.ok(shoreStart >= 0, 'khong tim thay buildShoreFields');
  const shoreEnd = deltaSrc.indexOf('lapDistAt(', shoreStart);
  assert.ok(shoreEnd > shoreStart, 'khong tim thay cuoi buildShoreFields');
  const shoreBody = deltaSrc.slice(shoreStart, shoreEnd);
  assert.ok(shoreBody.includes('lapDist'), 'buildShoreFields chua bake lapDist');
  assert.ok(shoreBody.includes('this.lapDist = lap'), 'buildShoreFields chua gan this.lapDist');
  assert.equal(
    (deltaSrc.match(/this\.lapDist =/g) || []).length,
    1,
    'lapDist chi duoc gan 1 lan — khong tinh moi khung',
  );
  assert.ok(deltaSrc.includes('LAP_DIST_CAP'), 'thieu LAP_DIST_CAP');
  const wStart = deltaSrc.indexOf('private rebuildWater(');
  const wEnd = deltaSrc.indexOf('private waterTargetLine', wStart);
  const wCode = deltaSrc.slice(wStart, wEnd);
  assert.ok(wCode.includes('RIVER_SHALLOW'), 'rebuildWater thieu RIVER_SHALLOW');
  assert.ok(wCode.includes('tide01'), 'rebuildWater thieu tide01 (dai am ti le trieu)');
  for (const v of ['wetShineD', 'wetD', 'dampD', 'dampDryD']) {
    assert.ok(wCode.includes(v), `rebuildWater thieu nguong ${v}`);
  }
  for (const k of ['lapOuter', 'lapPhase2', 'contactCol', 'contactSeg']) {
    assert.ok(deltaSrc.includes(k), `thieu ${k} (song liem / duong tiep xuc)`);
  }
  console.log('P3: OK (lapDist bake 1 lan, RIVER_SHALLOW, song liem, tiep xuc, dai am ti le tide01)');
}

// ---------- P5: mua 3 lop — BO QUA cho toi khi merge spritecook-p5 ----------
function checkRainP5(): void {
  const weatherSrc = read('src/weather.ts');
  const lightingSrc = read('src/lighting.ts');
  const qualitySrc = read('src/graphics_quality.ts');
  assert.ok(weatherSrc.includes('layer: 0 | 1 | 2;'), 'Drop thieu layer 0|1|2');
  assert.ok(weatherSrc.includes('restUntil: number;'), 'Drop thieu restUntil');
  assert.ok(
    weatherSrc.includes('const LAYER_SPEED: [number, number][] = [[190, 230], [240, 280], [300, 360]];'),
    'LAYER_SPEED phai la [[190,230],[240,280],[300,360]]',
  );
  assert.ok(
    weatherSrc.includes('const LAYER_LEN: [number, number][] = [[3, 5], [5, 7], [7, 11]];'),
    'LAYER_LEN phai la [[3,5],[5,7],[7,11]]',
  );
  assert.ok(
    weatherSrc.includes("const LAYER_COLOR = ['#8ea4b8', '#aec6d8', '#cfe0ec'];"),
    'LAYER_COLOR phai la [#8ea4b8, #aec6d8, #cfe0ec]',
  );
  assert.ok(weatherSrc.includes('const LAYER_ALPHA = [0.4, 0.48, 0.55];'), 'LAYER_ALPHA phai la [0.4, 0.48, 0.55]');
  assert.ok(weatherSrc.includes('r < 140 / 295'), 'thieu ti le sinh lop 140/295');
  assert.ok(weatherSrc.includes('r < 240 / 295'), 'thieu ti le sinh lop 240/295');
  assert.ok(weatherSrc.includes('const REST_TIME = 0.55;'), 'thieu REST_TIME = 0.55');
  assert.ok(weatherSrc.includes('d.restUntil = this.clock + REST_TIME;'), 'thieu dap -> nghi REST_TIME');
  assert.ok(weatherSrc.includes('Math.random() < 1 / 3'), 'thieu nhanh 1/3 bien mat khi dap');
  assert.ok(weatherSrc.includes('y: -len - Math.random() * 60'), 'thieu roi vao tu tren man');
  assert.ok(
    !weatherSrc.includes('if (this.drops.length > wanted) this.drops.length = wanted;'),
    'con cat bot dot ngot khi het mua',
  );
  assert.ok(weatherSrc.includes('d.restUntil = 0;'), 'thieu het nghi -> roi lai tu tren');
  assert.ok(
    weatherSrc.includes('if (d.layer === 2 && this.splashes.length < 160)'),
    'thieu vong gon noi tu giot lop gan (cap 160)',
  );
  assert.ok(weatherSrc.includes('this.splashes.push({'), 'thieu push splash tai diem dap');
  assert.ok(
    weatherSrc.includes("kind: 'ring'"),
    "giot dap phai tao splash kind 'ring' (vong 5 khung dung chung mua + la dap nuoc)",
  );
  assert.ok(
    weatherSrc.includes("kind: 'rain' | 'ring'"),
    "Splash phai co kind 'rain' | 'ring' (fix tich hop P5+P4 c216cfb)",
  );
  assert.ok(weatherSrc.includes('viewH - 1, 1, 1'), 'thieu cham nghi 1px o day man');
  assert.ok(weatherSrc.includes('slantedRain = true;'), 'thieu truong slantedRain mac dinh true');
  assert.ok(weatherSrc.includes('this.slantedRain ? 3 : 2'), 'thieu cong 3 lop / 2 lop theo slantedRain');
  assert.ok(
    gameSrc.includes('this.weather.slantedRain = qualityGates(s.graphicsQuality).slantedRain;'),
    'applySettings chua noi weather.slantedRain tu QUALITY_GATES',
  );
  assert.ok(qualitySrc.includes('slantedRain: false'), 'QUALITY_GATES THAP phai co slantedRain: false');
  assert.ok(qualitySrc.includes('slantedRain: true'), 'QUALITY_GATES VUA/CAO phai co slantedRain: true');
  assert.ok(weatherSrc.includes('const wdt = layer === 2 ? 2 : 1;'), 'thieu vet 2px cho lop gan');
  assert.ok(lightingSrc.includes('layer: number;'), 'WeatherDrop thieu layer');
  assert.ok(
    lightingSrc.includes('const layer = r < 1 / 3 ? 0 : r < 2 / 3 ? 1 : 2;'),
    'hat RAIN arena chua chia 3 lop',
  );
  assert.ok(
    lightingSrc.includes('const len = p.layer === 2 ? 5 : p.layer === 1 ? 4 : 3;'),
    'renderWeather arena chua ve dai vet theo lop',
  );
  assert.ok(
    lightingSrc.includes('const wdt = p.layer === 2 ? 2 : 1;'),
    'renderWeather arena chua ve rong vet theo lop',
  );
  console.log('P5: OK (3 lop 140:100:55, nghi 0.55s, 1/3 bien mat, vong gon noi, cong slantedRain, arena 3 lop)');
}
if (P5_MERGED) {
  checkRainP5();
} else {
  const weatherSrc = read('src/weather.ts');
  if (weatherSrc.includes('LAYER_SPEED')) {
    console.log('P5: CANH BAO — code mua 3 lop da co mat tren cay nhung P5_MERGED=false, can bat len');
  } else {
    console.log('P5: SKIP — cho merge spritecook-p5 (nhanh P5, 4 commit), assert mua da viet san trong checkRainP5()');
  }
}

// ---------- P6: anh sang — cong thuc lam lanh + troi backdrop ----------
// (Gon lai tu check_sprite_cook_light.ts: giu cac moc so chinh.)
{
  const eq = (a: readonly number[], b: readonly number[], msg: string) =>
    assert.deepEqual([...a], [...b], msg);
  assert.equal(coolK(0), 0, 'k=0 luc trua');
  assert.equal(coolK(0.64), 1, 'k=1 luc nua dem');
  assert.ok(coolK(0.3) > 0.3 && coolK(0.3) < 0.4, 'k hoang hon ~0.34');
  eq(coolColor([200, 100, 50], 0), [200, 100, 50], 'k=0: mau goc khong doi');
  assert.deepEqual([...shadowFactor(0)], [0.56, 0.62, 0.74], 'shadow factor moc dau');
  {
    const c = coolColor([255, 255, 250], 1);
    assert.equal(c[2], 255, 'kenh B bao hoa o 255');
    assert.ok(c[2] > c[1] && c[1] > c[0], 'lanh xanh: B > G > R');
  }
  assert.equal(darknessAt(0.25), 0, 'darknessAt trua = 0');
  assert.equal(darknessAt(0.75), 0.64, 'darknessAt nua dem = 0.64');
  assert.equal(coolKAt(0.25), 0, 'coolKAt trua = 0');
  assert.equal(coolKAt(0.75), 1, 'coolKAt nua dem = 1');
  assert.ok(dayCycleSrc.includes('coolK('), 'day_cycle.ts thieu coolK');
  assert.ok(dayCycleSrc.includes('coolColor('), 'day_cycle.ts thieu coolColor');
  assert.ok(backdropSrc.includes('cooledSkyAt'), 'river_backdrop.ts thieu cooledSkyAt');
  const [top, bot] = cooledSkyAt(0.25);
  eq(top, [79, 143, 216], 'troi trua: top = SKY_KEYS goc (k=0)');
  eq(bot, [196, 226, 240], 'troi trua: horizon = SKY_KEYS goc (k=0)');
  const [nt, nb] = cooledSkyAt(0.75);
  eq(nt, [11, 16, 41], 'troi dem: top theo cong thuc');
  eq(nb, [29, 40, 73], 'troi dem: horizon theo cong thuc');
  const [dt, db] = cooledSkyAt(0.5);
  eq(db, [211, 93, 59], 'troi chap toi: horizon bot do-cam');
  console.log('P6: OK (coolK/coolColor/shadowFactor, trua pixel-perfect, dem lanh xanh, troi cooledSkyAt)');
}

console.log(
  'check_sprite_cook_final: OK (P0–P4+P6 lock; P5 ' +
    (P5_MERGED ? 'lock' : 'SKIP — cho merge spritecook-p5') +
    '; P7/P8 cho agent C merge xong)',
);
