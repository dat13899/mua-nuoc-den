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
// P7/P8 (nuoc dang theo giai doan, gio+sway) DA merge vao master (C:
// merge 4991858 + wire 737c98e) nen assert chay day du o day.
// P7: 4 bac cung + ao cham hon song; P8: 1 nguon gio chung src/wind.ts.
import { DeltaWorld } from '../src/delta_world.ts';
import { windSway, windSwayQ, WIND_FREQ_SLOW, WIND_FREQ_FAST, WIND_FREQ_GRASS, WIND_FREQ_RIPPLE } from '../src/wind.ts';
import { rippleAmp } from '../src/water_renderer.ts';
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
    weatherSrc.includes('const LAYER_LEN: [number, number][] = [[3, 5], [6, 9], [11, 17]];'),
    'LAYER_LEN phai la [[3,5],[6,9],[11,17]] (Audit5 B#7: vet gan dai hon',
  );
  assert.ok(
    weatherSrc.includes("const LAYER_COLOR = ['#8ea4b8', '#b8d0e0', '#e8f2f8'];"),
    'LAYER_COLOR phai la [#8ea4b8, #b8d0e0, #e8f2f8] (Audit5 B#7)',
  );
  assert.ok(weatherSrc.includes('const LAYER_ALPHA = [0.45, 0.55, 0.8];'), 'LAYER_ALPHA phai la [0.45, 0.55, 0.8] (Audit5 B#7)');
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
  assert.ok(weatherSrc.includes('const wdt = layer === 2 ? 3 : layer === 1 ? 2 : 1;'), 'thieu vet 3px cho lop gan (Audit5 B#7: cu 2px)');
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

// ---------- P7: nuoc dang theo giai doan — 4 bac cung + ao cham hon song ----------
// (Gon lai tu check_sprite_cook_p7.ts: giu cac moc so + hanh vi runtime chinh.)
{
  assert.ok(deltaSrc.includes('const TIDE_STAGES = 4;'), 'thieu TIDE_STAGES = 4');
  assert.ok(deltaSrc.includes('const TIDE_RANGE = 0.31;'), 'thieu TIDE_RANGE = 0.31');
  assert.ok(deltaSrc.includes('const TIDE_STAGE_CUTS = [0.08, 0.4, 0.75];'), 'thieu TIDE_STAGE_CUTS = [0.08, 0.4, 0.75]');
  const stStart = deltaSrc.indexOf('setTime(time01: number) {');
  assert.ok(stStart >= 0, 'khong tim thay setTime');
  const stBody = deltaSrc.slice(stStart, deltaSrc.indexOf('const arc =', stStart));
  assert.ok(stBody.includes('this.tide < TIDE_STAGE_CUTS[0] ? 0'), 'setTime chua tinh bac theo nguong TIDE_STAGE_CUTS');
  assert.ok(stBody.includes('stage / (TIDE_STAGES - 1)'), 'setTime chua tinh muc bac stage/(TIDE_STAGES-1)');
  assert.ok(stBody.includes('this.waterLine = this.stageLine;'), 'waterLine phai lay tu stageLine (luong hoa)');
  assert.ok(!/this\.waterLine = LOW_WATER \+ this\.tide/.test(stBody), 'setTime con gan waterLine lien tuc theo tide');
  assert.ok(stBody.includes('this.stageChanged = true;'), 'setTime chua dat stageChanged khi doi bac');
  const rwStart = deltaSrc.indexOf('renderWater(ctx: CanvasRenderingContext2D');
  assert.ok(rwStart >= 0, 'khong tim thay renderWater');
  assert.ok(/stageChanged[\s\S]{0,600}rebuildWater\(40\)/.test(deltaSrc.slice(rwStart, rwStart + 2200)), 'doi bac phai rebuild 40 hang/khung, khong Infinity');
  assert.ok(gameSrc.includes("'🌊 Nước đang lên…'"), 'thieu tin chat nuoc len khi doi bac');
  assert.ok(gameSrc.includes("'🌊 Nước đang rút…'"), 'thieu tin chat nuoc rut khi doi bac');
  assert.ok(gameSrc.includes('private prevTideStage = -1;'), 'thieu field prevTideStage o game.ts');
  assert.ok(deltaSrc.includes('this.stillCatchUpAt = time + 0.5 + 0.2 * this.tideStage;'), 'thieu delay nuoc tu bat kip 0.5 + 0.2*bac');
  assert.ok(deltaSrc.includes('grp[y * w + x] === 1 ? stillLine : line'), 'rebuildWater chua dung muc theo nhom (tu = stillLine)');
  {
    const w = new DeltaWorld(2400, 1800);
    w.setTime(0.25);
    assert.equal(w.tideStage, 0, 'buoi trua phai bac 0 (nuoc rong)');
    assert.ok(Math.abs(w.waterLine - 0.12) < 1e-9, 'bac 0 phai o muc LOW_WATER 0.12');
    w.setTime(0.35);
    assert.ok(w.tideStage >= 1, '0.35 phai qua bac 1 de thuyen het lo');
    w.setTime(0.5);
    assert.equal(w.tideStage, 2, 'chieu toi phai bac 2');
    w.setTime(0.75);
    assert.equal(w.tideStage, 3, 'nua dem phai bac 3');
    assert.ok(Math.abs(w.waterLine - 0.43) < 1e-9, 'bac 3 phai o muc lon nhat 0.43');
    const w2 = new DeltaWorld(2400, 1800);
    w2.setTime(0.25);
    assert.equal(w2.stillStageLine, w2.stageLine, 'mo run: nuoc tu phai cung muc nuoc mo');
    w2.setTime(0.42);
    assert.equal(w2.tideStage, 1, '0.42 phai bac 1');
    assert.equal(w2.stillStageLine, 0.12, 'nuoc tu chua bat kip ngay sau khi doi bac (con 0.12)');
  }
  console.log('P7: OK (4 bac cung 0.08/0.4/0.75, muc 0.12/0.223/~/0.43, doi bac rebuild 40 hang, ao cham 0.5+0.2*bac)');
}

// ---------- P8: gio — 1 nguon gio chung + tan duoc het "keo mut" + rung song cung pha ----------
// (Gon lai tu check_sprite_cook_p8.ts: giu API + dong nhat so hoc + cac moc khoa.)
{
  const close = (a: number, b: number, msg: string) => assert.ok(Math.abs(a - b) < 1e-12, `${msg}: ${a} != ${b}`);
  assert.equal(WIND_FREQ_SLOW, 0.9, 'WIND_FREQ_SLOW phai 0.9 (nhip dua cu)');
  assert.equal(WIND_FREQ_FAST, 1.3, 'WIND_FREQ_FAST phai 1.3 (nhip dien dien cu)');
  assert.equal(WIND_FREQ_GRASS, 1.8, 'WIND_FREQ_GRASS phai 1.8 (nhip co cu)');
  assert.equal(WIND_FREQ_RIPPLE, 4.8, 'WIND_FREQ_RIPPLE phai 4.8 (nhip rung song cu)');
  close(windSway(2.5, 1.7, 3, 0.9), Math.sin(2.5 * 0.9 + 1.7) * 3, 'dua phai = sin(time*0.9+seed)*3');
  assert.equal(windSwayQ(2.5, 2.3, 2, 1.1), Math.round(Math.sin(2.5 * 1.1 + 2.3) * 2), 'chuoi swayQ phai = round(sin(time*1.1+seed)*2)');
  close(windSway(2.5, 0.013 * 100 + 0.7 * 6, 2 + 0.3 * 8, 1.8), Math.sin(2.5 * 1.8 + 0.013 * 100 + 0.7 * 6) * (2 + 0.3 * 8), 'co phai = sin(clock*1.8+x*0.013+seed*6)*(2+wind*8)');
  assert.equal(rippleAmp(0), 0, 'rippleAmp hang 0 phai 0 (bong sat bo dung yen)');
  assert.equal(rippleAmp(3), 1, 'rippleAmp hang 3 phai 1');
  assert.equal(rippleAmp(30), 2, 'rippleAmp hang 30 phai 2');
  close(windSwayQ(2.5, 10 * 0.48, 1, 4.8), Math.round(Math.sin(10 * 0.48 + 2.5 * 4.8) * 1), 'rung song hang 10 phai = round(sin(sy*0.48+time*4.8)*1)');
  const windSrc = read('src/wind.ts');
  for (const fn of ['export function windPhase', 'export function windSway', 'export function windSwayQ', 'export function phaseFor', 'export function setWind', 'export function getWind', 'export function windAmp']) {
    assert.ok(windSrc.includes(fn), `wind.ts thieu ${fn}`);
  }
  assert.ok(gameSrc.includes(`import { setWind } from './wind';`), 'game.ts chua import setWind');
  assert.ok(gameSrc.includes('setWind(1, this.weather.wind); // P8'), 'game.ts chua cap nhat gio moi khung');
  assert.ok(deltaRenderSrc.includes("import { windSwayQ } from './wind';"), 'delta_render chua import windSwayQ');
  assert.ok(!deltaRenderSrc.includes('Math.sin(time * 0.9'), 'delta_render con sin(time*0.9) roi (dua)');
  assert.ok(!deltaRenderSrc.includes('Math.sin(time * 1.1'), 'delta_render con sin(time*1.1) roi (chuoi)');
  assert.ok(deltaRenderSrc.includes('const sway = windSwayQ(time, seed, 3); // P8: cu sin(time*0.9+seed)*3'), 'renderPalm chua doc windSwayQ');
  assert.ok(deltaRenderSrc.includes('const sway = windSwayQ(time, seed, 2, 1.1); // P8: cu sin(time*1.1+seed)*2'), 'renderBanana chua doc windSwayQ');
  const grassSrc = read('src/grass.ts');
  assert.ok(grassSrc.includes("import { windSway, WIND_FREQ_GRASS } from './wind';"), 'grass chua import windSway/WIND_FREQ_GRASS');
  assert.ok(!grassSrc.includes('Math.sin(clock * 1.8'), 'grass con sin(clock*1.8) roi (co tranh)');
  const plantSrc = read('src/plant_sprites.ts');
  assert.ok(plantSrc.includes("import { windSwayQ, WIND_FREQ_FAST } from './wind';"), 'plant_sprites chua import windSwayQ/WIND_FREQ_FAST');
  assert.ok(!plantSrc.includes('Math.sin(time * 1.3'), 'plant_sprites con sin(time*1.3) roi (dien dien)');
  const banyanSrc = read('src/banyan.ts');
  assert.ok(banyanSrc.includes("import { windSway } from './wind';"), 'banyan chua import windSway');
  assert.ok(!banyanSrc.includes('Math.sin(time'), 'banyan con sin(time) roi (re tren khong)');
  assert.ok(waterSrc.includes("import { windSwayQ, windAmp, WIND_FREQ_RIPPLE } from './wind';"), 'water_renderer chua import windSwayQ/windAmp/WIND_FREQ_RIPPLE');
  assert.ok(!waterSrc.includes('Math.sin(sy * 0.48 + time * 4.8'), 'water_renderer con sin(sy*0.48+time*4.8) roi (rung song)');
  assert.ok(waterSrc.includes('windSwayQ(time, sy * 0.48, rippleAmp(sy) * windAmp(1), WIND_FREQ_RIPPLE);'), 'vong rung chinh chua doc windSwayQ + rippleAmp');
  // Tan duoc: sway + canh chia tu mep tan + vom lech + mu uot (7.1).
  assert.ok(deltaRenderSrc.includes('const swayQ = windSwayQ(time, seed, 2); // P8: tan nang, bien do nho'), 'renderMangrove chua tinh swayQ');
  assert.ok(deltaRenderSrc.includes('const drawTwig = (x0: number, y0: number, x1: number, y1: number) => {'), 'renderMangrove chua co drawTwig (canh chia)');
  assert.ok(deltaRenderSrc.includes('{ x: 52, y: 31, r: 7, rx: 9, ry: 6 }, // vom nho thap han phai (thap hon vom to)'), 'thieu vom nho phai thap (Audit5 B#4: lech manh hon P8)');
  assert.ok(!deltaRenderSrc.includes('{ x: 30, y: 29, r: 8 },'), 'con cum dem day cu (noi cac vom thanh khoi)');
  assert.ok(deltaRenderSrc.includes("if (blobMode === 'mangrove' && ny < -0.3 && inside(px + 0.5, py - 4.5).depth <= 0) idx = palette.length - 1;"), 'thieu mu uot tren dinh cum la (duoc)');
  assert.ok(deltaRenderSrc.includes("kind === 'MANGROVE' ? windSwayQ(time, seed, 2) : 0;"), 'treeReflectionSprite MANGROVE chua lay khung sway');
  const terrainSrc2 = read('src/terrain.ts');
  assert.ok(terrainSrc2.includes('return renderMangrove(ctx, t.x, t.y, t.id, performance.now() / 1000); // P8: tan sway theo gio'), 'terrain chua truyen time vao renderMangrove');
  console.log('P8: OK (1 nguon gio wind.ts, dong nhat so hoc, duoc sway + vom lech + mu uot, rung song cung pha)');
}

// ---------- 7.3 (audit 3, 4.3): cap dan gan nhat luc seed >= 40, trong san ----------
// Goc: placeKids chon o doc lap voi dan SQUARE nen tre dung chung o voi dan,
// jitter dua cap dan–tre xuong toi 6.6 (audit do 23). Fix: plazaCellSpot nhan
// avoid (diem da dat), claimPlazaCell giu diem that, placeKids tranh diem dan.
// Idle dan lang da co day tach <40 o villagers.ts; tre choi duoi bat co tinh
// chay sat nhau luc choi nen chi khoa luc seed o day.
{
  const { generateChapter } = await import('../src/delta_gen.ts');
  const { CHAPTERS } = await import('../src/delta_chapters.ts');
  const { placeKids } = await import('../src/run_setup.ts');
  const minPair = (pts: { x: number; y: number }[]) => {
    let m = Infinity;
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) m = Math.min(m, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
    return m;
  };
  for (let seed = 0; seed < 5; seed++) {
    const layout = generateChapter(CHAPTERS.BEN_DAU_NGUON, 2400, 1800, 1000 + seed * 7919);
    const w = new DeltaWorld(2400, 1800, layout);
    let cells = 0;
    for (let i = 0; ; i++) { if (!w.plazaCell(i)) break; cells++; }
    assert.ok(cells >= 8, `seed ${seed}: san chi co ${cells} o, khong du cho 4 dan + 4 tre`);
    const claimed: { x: number; y: number }[] = [];
    const folkSpots: { x: number; y: number }[] = [];
    for (let n = 0; n < 4; n++) {
      let best: { x: number; y: number } | null = null;
      let bestI = -1;
      let bestD = -1;
      for (let i = 0; i < cells; i++) {
        const c = w.plazaCell(i)!;
        if (claimed.some((o) => o.x === c.x && o.y === c.y)) continue;
        let m = Infinity;
        for (const o of claimed) m = Math.min(m, Math.hypot(c.x - o.x, c.y - o.y));
        if (m > bestD) { bestD = m; best = c; bestI = i; }
      }
      assert.ok(best, `seed ${seed}: het o khi claim dan thu ${n}`);
      claimed.push(best);
      folkSpots.push(w.plazaCellSpot(bestI, folkSpots) ?? best);
    }
    const kids: { x: number; y: number; vx: number; vy: number; seed: number }[] = [];
    placeKids(w, kids, folkSpots);
    assert.equal(kids.length, 4, `seed ${seed}: chi dat duoc ${kids.length}/4 tre`);
    const all = [...folkSpots, ...kids.map((k) => ({ x: k.x, y: k.y }))];
    const dMin = minPair(all);
    assert.ok(dMin >= 40, `seed ${seed}: cap dan gan nhat ${dMin.toFixed(1)} < 40`);
    const pz = (w as any).plaza;
    assert.ok(all.every((p) => p.x >= pz.x0 && p.x <= pz.x1 && p.y >= pz.y0 && p.y <= pz.y1), `seed ${seed}: co diem dung ngoai san`);
  }
  console.log('7.3: OK (cap dan gan nhat >= 40 luc seed, 5 seed, 4 dan + 4 tre, trong san)');
}

console.log(
  'check_sprite_cook_final: OK (P0–P4+P6 lock; P5 ' +
    (P5_MERGED ? 'lock' : 'SKIP — cho merge spritecook-p5') +
    '; P7/P8 lock)',
);
