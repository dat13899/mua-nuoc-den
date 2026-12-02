// Self-check: gio P8 SpriteCook — 1 nguon gio chung (src/wind.ts).
// - windSway(time, phase, amp, freq) = sin(time*freq + phase)*amp: tai t = 0
//   tra ve dung gia tri cu nen doi sang doc wind.ts khong lam anh doi dot ngot.
// - 2 nhom khong chung nhip: cay lon cham (WIND_FREQ_SLOW 0.9), co/la nhanh
//   (FAST 1.3 / GRASS 1.8), rung song (RIPPLE 4.8); lech pha theo vi tri/seed.
// - Game cap nhat (huong, manh) 1 lan/khung qua setWind(1, weather.wind);
//   windAmp(amp) = amp dung nhu cu khi troi quang (strength 0.3).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_sprite_cook_p8.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  windPhase, windSway, windSwayQ, phaseFor, wind, setWind, getWind, windAmp,
  WIND_FREQ_SLOW, WIND_FREQ_FAST, WIND_FREQ_GRASS, WIND_FREQ_RIPPLE,
} from '../src/wind.ts';
import { rippleAmp } from '../src/water_renderer.ts';

const root = new URL('..', import.meta.url).pathname;
const windSrc = fs.readFileSync(root + 'src/wind.ts', 'utf8');
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const close = (a: number, b: number, msg: string) => assert.ok(Math.abs(a - b) < 1e-12, `${msg}: ${a} != ${b}`);

// --- P8-1: wind.ts co du API + hang so tan so ---
assert.ok(windSrc.includes('export const WIND_FREQ_SLOW = 0.9;'), 'thieu WIND_FREQ_SLOW = 0.9');
assert.ok(windSrc.includes('export const WIND_FREQ_FAST = 1.3;'), 'thieu WIND_FREQ_FAST = 1.3');
assert.ok(windSrc.includes('export const WIND_FREQ_GRASS = 1.8;'), 'thieu WIND_FREQ_GRASS = 1.8');
assert.ok(windSrc.includes('export const WIND_FREQ_RIPPLE = 4.8;'), 'thieu WIND_FREQ_RIPPLE = 4.8');
assert.equal(WIND_FREQ_SLOW, 0.9, 'WIND_FREQ_SLOW phai 0.9 (nhip dua cu)');
assert.equal(WIND_FREQ_FAST, 1.3, 'WIND_FREQ_FAST phai 1.3 (nhip dien dien cu)');
assert.equal(WIND_FREQ_GRASS, 1.8, 'WIND_FREQ_GRASS phai 1.8 (nhip co cu)');
assert.equal(WIND_FREQ_RIPPLE, 4.8, 'WIND_FREQ_RIPPLE phai 4.8 (nhip rung song cu)');
for (const fn of ['export function windPhase', 'export function windSway', 'export function windSwayQ', 'export function phaseFor', 'export function wind', 'export function setWind', 'export function getWind', 'export function windAmp']) {
  assert.ok(windSrc.includes(fn), `wind.ts thieu ${fn}`);
}

// --- P8-1: dong nhat so hoc voi cong thuc cu (tai t = 0 va tong quat) ---
close(windPhase(0, 1.7, 0.9), 1.7, 'windPhase t=0 phai = phase cu');
close(windPhase(2.5, 1.7, 0.9), 2.5 * 0.9 + 1.7, 'windPhase = time*freq + phase');
// Dua: sin(time*0.9 + seed)*3 — 7 tu the.
close(windSway(0, 1.7, 3, 0.9), Math.sin(1.7) * 3, 'dua t=0 phai = sin(seed)*3');
close(windSway(2.5, 1.7, 3, 0.9), Math.sin(2.5 * 0.9 + 1.7) * 3, 'dua phai = sin(time*0.9+seed)*3');
assert.equal(windSwayQ(0, 1.7, 3, 0.9), Math.round(Math.sin(1.7) * 3), 'dua swayQ t=0 phai = round(sin(seed)*3)');
assert.ok(Number.isInteger(windSwayQ(1.3, 0.4, 3, 0.9)), 'swayQ phai tra so nguyen (key cache)');
// Chuoi: sin(time*1.1 + seed)*2 — 5 tu the.
close(windSway(2.5, 2.3, 2, 1.1), Math.sin(2.5 * 1.1 + 2.3) * 2, 'chuoi phai = sin(time*1.1+seed)*2');
// Dien dien: sin(time*1.3 + x)*wind*1.5.
close(windSway(2.5, 0.5, 1.5, 1.3), Math.sin(2.5 * 1.3 + 0.5) * 1.5, 'dien dien phai = sin(time*1.3+x)*wind*1.5');
// Co tranh: sin(clock*1.8 + x*0.013 + seed*6)*(2 + wind*8).
close(windSway(2.5, 0.013 * 100 + 0.7 * 6, 2 + 0.3 * 8, 1.8), Math.sin(2.5 * 1.8 + 0.013 * 100 + 0.7 * 6) * (2 + 0.3 * 8), 'co phai = sin(clock*1.8+x*0.013+seed*6)*(2+wind*8)');
// Da (re tren khong): sin(time*1.1 + i*0.7)*6; re duoi: sin(time*0.6 + i)*2.
close(windSway(2.5, 3 * 0.7, 6, 1.1), Math.sin(2.5 * 1.1 + 3 * 0.7) * 6, 'da dem phai = sin(time*1.1+i*0.7)*6');
close(windSway(2.5, 3, 2, 0.6), Math.sin(2.5 * 0.6 + 3) * 2, 'da ngay phai = sin(time*0.6+i)*2');
// Rung song phan chieu: sin(sy*0.48 + time*4.8)*amp.
close(windSway(2.5, 10 * 0.48, 1.6, 4.8), Math.sin(10 * 0.48 + 2.5 * 4.8) * 1.6, 'rung song phai = sin(sy*0.48+time*4.8)*amp');

// --- P8-1: phaseFor + wind() + windAmp ---
assert.equal(phaseFor(100, 200), phaseFor(100, 200), 'phaseFor phai xac dinh (khong random moi khung)');
assert.ok(phaseFor(100, 200) >= 0 && phaseFor(100, 200) < Math.PI * 2, 'phaseFor phai trong [0, 2pi)');
assert.ok(Math.abs(phaseFor(100, 200) - phaseFor(101, 200)) > 1e-9, 'phaseFor phai lech theo vi tri');
{
  const w0 = wind(0, 100, 200);
  const w1 = wind(1, 100, 200);
  assert.ok(w1.phase > w0.phase, 'wind().phase phai tang theo thoi gian');
  assert.equal(w0.dir, 1, 'gio mac dinh thoi ve dong (+1, nhu mua nghieng)');
}
close(windAmp(3, 0.3), 3, 'windAmp troi quang (0.3) phai = amp dung nhu cu');
assert.ok(windAmp(3, 1) > 3, 'windAmp mua/gio chuong phai manh hon troi quang');
close(windAmp(3, 0), 3 * 0.85, 'windAmp gio lang (0) = 0.85x');
{
  setWind(1, 0.9);
  assert.equal(getWind().strength, 0.9, 'setWind/getWind phai nho strength');
  setWind(1, 0.3);
  assert.equal(getWind().strength, 0.3, 'setWind phai tra ve troi quang sau test');
}

// --- P8-1: game.ts noi setWind 1 lan/khung ---
assert.ok(gameSrc.includes(`import { setWind } from './wind';`), 'game.ts chua import setWind');
assert.ok(gameSrc.includes('setWind(1, this.weather.wind); // P8'), 'game.ts chua cap nhat gio moi khung sau weather.update');


// --- P8-2: dua + den long treo doc wind.ts ---
const deltaSrc = fs.readFileSync(root + 'src/delta_render.ts', 'utf8');
assert.ok(deltaSrc.includes("import { windSwayQ } from './wind';"), 'delta_render chua import windSwayQ');
assert.ok(!deltaSrc.includes('Math.sin(time * 0.9'), 'delta_render con sin(time*0.9) roi (dua)');
assert.ok(deltaSrc.includes('const sway = windSwayQ(time, seed, 3); // P8: cu sin(time*0.9+seed)*3'), 'renderPalm chua doc windSwayQ');
assert.ok(deltaSrc.includes("const swayQ = kind === 'PALM' ? windSwayQ(time, seed, 3)"), 'treeReflectionSprite PALM chua doc windSwayQ');
assert.ok(deltaSrc.includes('const sway = windSwayQ(time, seed, 3); // P8: cung khung sway voi renderPalm'), 'treeUprightCanvas PALM chua doc windSwayQ');
assert.ok(deltaSrc.includes('const swing = windSwayQ(time, x * 0.01, 1.2, 1.6);'), 'den long LANTERN chua doc windSwayQ');
assert.ok(deltaSrc.includes('const sw = windSwayQ(time, 0, 1, 2.2) * 2;'), 'den long nguoi la chua doc windSwayQ');
close(windSwayQ(2.5, 0.01 * 100, 1.2, 1.6), Math.round(Math.sin(2.5 * 1.6 + 0.01 * 100) * 1.2), 'den long phai = round(sin(time*1.6+x*0.01)*1.2)');
// Con lai KHONG phai gio — giu nguyen co tinh (khong ep qua wind.ts):
// dom dom bay (con trung, khong phai gio), dan lang lac/minh (hoat hinh nguoi),
// chop/tat den (cong sang, khong phai sway).
assert.ok(deltaSrc.includes('Math.sin(time * 0.7 + h * 20)'), 'dom dom phai giu sin rieng (con trung, khong phai gio)');
assert.ok(deltaSrc.includes('const swayQ = Math.round(Math.sin(time * 2));'), 'dan lang swayQ phai giu sin rieng (hoat hinh nguoi)');


// --- P8-3: chuoi doc wind.ts ---
assert.ok(!deltaSrc.includes('Math.sin(time * 1.1'), 'delta_render con sin(time*1.1) roi (chuoi)');
assert.ok(deltaSrc.includes('const sway = windSwayQ(time, seed, 2, 1.1); // P8: cu sin(time*1.1+seed)*2'), 'renderBanana chua doc windSwayQ');
assert.ok(deltaSrc.includes("kind === 'BANANA' ? windSwayQ(time, seed, 2, 1.1)"), 'treeReflectionSprite BANANA chua doc windSwayQ');
assert.ok(deltaSrc.includes('const sway = windSwayQ(time, seed, 2, 1.1); // P8: cung khung sway voi renderBanana'), 'treeUprightCanvas BANANA chua doc windSwayQ');
assert.equal(windSwayQ(2.5, 2.3, 2, 1.1), Math.round(Math.sin(2.5 * 1.1 + 2.3) * 2), 'chuoi swayQ phai = round(sin(time*1.1+seed)*2)');


// --- P8-4: co tranh doc wind.ts ---
const grassSrc = fs.readFileSync(root + 'src/grass.ts', 'utf8');
assert.ok(grassSrc.includes("import { windSway, WIND_FREQ_GRASS } from './wind';"), 'grass chua import windSway/WIND_FREQ_GRASS');
assert.ok(!grassSrc.includes('Math.sin(clock * 1.8'), 'grass con sin(clock*1.8) roi (co tranh)');
assert.ok(grassSrc.includes('windSway(clock, k.x * 0.013 + k.seed * 6, 2 + wind * 8, WIND_FREQ_GRASS) + wind * 5;'), 'drawClump chua doc windSway');
// Sinh map (patch/seed theo vi tri, khong theo thoi gian) giu nguyen — khong phai sway.
assert.ok(grassSrc.includes('const patch = Math.sin(x * 0.006'), 'sinh dong co (patch) phai giu nguyen');
assert.ok(grassSrc.includes('const seed = Math.abs(Math.sin(x * 12.9898 + y * 78.233)'), 'sinh seed co phai giu nguyen');


// --- P8-5: dien dien doc wind.ts ---
const plantSrc = fs.readFileSync(root + 'src/plant_sprites.ts', 'utf8');
assert.ok(plantSrc.includes("import { windSwayQ, WIND_FREQ_FAST } from './wind';"), 'plant_sprites chua import windSwayQ/WIND_FREQ_FAST');
assert.ok(!plantSrc.includes('Math.sin(time * 1.3'), 'plant_sprites con sin(time*1.3) roi (dien dien)');
assert.ok(plantSrc.includes('const sw = windSwayQ(time, x, wind * 1.5, WIND_FREQ_FAST);'), 'drawDienDien chua doc windSwayQ');
assert.ok(plantSrc.includes('const x = Math.sin(n * 127.1) * 43758.5453;'), 'ham rnd (hash theo vi tri) phai giu nguyen');


// --- P8-6: da (re tren khong) doc wind.ts ---
const banyanSrc = fs.readFileSync(root + 'src/banyan.ts', 'utf8');
assert.ok(banyanSrc.includes("import { windSway } from './wind';"), 'banyan chua import windSway');
assert.ok(!banyanSrc.includes('Math.sin(time'), 'banyan con sin(time) roi (re tren khong)');
assert.ok(banyanSrc.includes('windSway(time, i, 10, 1.3)'), 're dem dai ra chua doc windSway');
assert.ok(banyanSrc.includes('windSway(time, i * 0.7, 6, 1.1) : windSway(time, i, 2, 0.6);'), 're chinh chua doc windSway (dem 6 / ngay 2)');
assert.ok(banyanSrc.includes('windSway(time, i * 0.9 + 2, 4, 1.1) : windSway(time, i + 1, 2, 0.6);'), 're phu chua doc windSway (dem 4 / ngay 2)');
close(windSway(2.5, 3, 10, 1.3), Math.sin(2.5 * 1.3 + 3) * 10, 're dem dai ra phai = sin(time*1.3+i)*10');


// --- P8-7: tan duoc sway + silhouette het "keo mut" + mu uot (7.1) ---
const terrainSrc = fs.readFileSync(root + 'src/terrain.ts', 'utf8');
assert.ok(deltaSrc.includes('export function renderMangrove(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number, time: number)'), 'renderMangrove chua nhan time');
assert.ok(deltaSrc.includes('const swayQ = windSwayQ(time, seed, 2); // P8: tan nang, bien do nho'), 'renderMangrove chua tinh swayQ (±2 world = 1 virtual px)');
assert.ok(deltaSrc.includes('ctx.drawImage(sprite, bx - 64 + swayQ, by - 156, 128, 80);'), 'tan chinh chua lech theo swayQ');
assert.ok(deltaSrc.includes('ctx.drawImage(sprite2, bx - 6 + swayQ, by - 148, 76, 48);'), 'tan phu chua lech theo swayQ');
assert.ok(deltaSrc.includes('const drawTwig = (x0: number, y0: number, x1: number, y1: number) => {'), 'renderMangrove chua co drawTwig (canh chia)');
assert.ok(deltaSrc.includes('drawTwig(bx - 38 * twigDir + swayQ, by - 122, bx - 68 * twigDir + swayQ, by - 148);'), 'thieu canh chia trai-len (Audit5 B#4: dai 68, cu 56)');
assert.ok(deltaSrc.includes('drawTwig(bx + 38 * twigDir + swayQ, by - 134, bx + 70 * twigDir + swayQ, by - 152);'), 'thieu canh chia phai-len (Audit5 B#4: dai 70, cu 58)');
assert.ok(deltaSrc.includes('drawTwig(bx - 2 * twigDir + swayQ, by - 148, bx + 4 * twigDir + swayQ, by - 168);'), 'thieu canh chia dinh (bat dau o mep tan)');
// Cum tach roi: vom lech phai + cum day nho co, 2 cum dem day cu mat.
assert.ok(deltaSrc.includes('{ x: 52, y: 31, r: 7, rx: 9, ry: 6 }, // vom nho thap han phai (thap hon vom to)'), 'thieu vom nho phai thap (Audit5 B#4: lech manh hon P8)');
assert.ok(deltaSrc.includes('{ x: 30, y: 31, r: 4, rx: 9, ry: 3 }, // vay la phang che dinh than'), 'thieu vay la phang che dinh than');
assert.ok(!deltaSrc.includes('{ x: 30, y: 29, r: 8 },'), 'con cum dem day cu (noi cac vom thanh khoi)');
assert.ok(!deltaSrc.includes('{ x: 50, y: 29, r: 7 },'), 'con cum dem day cu (noi cac vom thanh khoi)');
// Mu uot chi cho duoc, khong doi bui/chuoi.
assert.ok(deltaSrc.includes("if (blobMode === 'mangrove' && ny < -0.3 && inside(px + 0.5, py - 4.5).depth <= 0) idx = palette.length - 1;"), 'thieu mu uot tren dinh cum la (duoc)');
// Bong phan chieu lay dung khung sway (P2) + key co swayQ (3 tu the, cache co gioi han).
assert.ok(deltaSrc.includes('const swayQ = windSwayQ(time, seed, 2); // P8: cung khung sway voi renderMangrove'), 'treeUprightCanvas MANGROVE chua tinh swayQ');
assert.ok(deltaSrc.includes('getCachedSprite(`m${seed}|${swayQ}`, 0, 0, 280, 240, (g) => renderMangrove(g, 140, 234, seed, time))'), 'treeUprightCanvas MANGROVE chua key theo swayQ (mapscale step 2: canvas 280x240 theo duoc 224)');
assert.ok(deltaSrc.includes("kind === 'MANGROVE' ? windSwayQ(time, seed, 2) : 0;"), 'treeReflectionSprite MANGROVE chua lay khung sway');
assert.ok(terrainSrc.includes('return renderMangrove(ctx, t.x, t.y, t.id, performance.now() / 1000); // P8: tan sway theo gio'), 'terrain chua truyen time vao renderMangrove');
// Sway duoc luong tu hoa 5 muc -2..2 world (= -1..+1 virtual px, buoc 0.5px;
// chi -2/0/+2 thay duoc, -1/+1 la trung gian sub-pixel) — cache upright co
// gioi han (6 seed x 5 tu the, nho hon dua 7 tu the).
for (let t = 0; t < 7; t += 0.11) {
  const q = windSwayQ(t, 46, 2);
  assert.ok(q >= -2 && q <= 2 && Number.isInteger(q), 'swayQ duoc phai trong -2..2 (5 muc luong tu)');
}


// --- P8-8: rung song phan chieu doc pha gio chung ---
const waterSrc = fs.readFileSync(root + 'src/water_renderer.ts', 'utf8');
assert.ok(waterSrc.includes("import { windSwayQ, windAmp, WIND_FREQ_RIPPLE } from './wind';"), 'water_renderer chua import windSwayQ/windAmp/WIND_FREQ_RIPPLE');
assert.ok(!waterSrc.includes('Math.sin(sy * 0.48 + time * 4.8'), 'water_renderer con sin(sy*0.48+time*4.8) roi (rung song)');
assert.ok(waterSrc.includes('windSwayQ(time, sy * 0.48, rippleAmp(sy) * windAmp(1), WIND_FREQ_RIPPLE);'), 'vong rung chinh chua doc windSwayQ + rippleAmp');
assert.ok(waterSrc.includes('windSwayQ(time, sy * 0.48 + 1.3, rippleAmp(sy) * 2 * windAmp(1), WIND_FREQ_RIPPLE);'), 'vong rung soft chua doc windSwayQ + rippleAmp (gap doi)');
assert.equal(rippleAmp(0), 0, 'rippleAmp hang 0 phai 0 (bong sat bo dung yen)');
assert.equal(rippleAmp(2), 0, 'rippleAmp hang 2 phai 0');
assert.equal(rippleAmp(3), 1, 'rippleAmp hang 3 phai 1');
assert.equal(rippleAmp(29), 1, 'rippleAmp hang 29 phai 1');
assert.equal(rippleAmp(30), 2, 'rippleAmp hang 30 phai 2');
assert.equal(rippleAmp(100), 2, 'rippleAmp hang xa phai 2');
close(windSwayQ(2.5, 10 * 0.48, 1, 4.8), Math.round(Math.sin(10 * 0.48 + 2.5 * 4.8) * 1), 'rung song hang 10 (amp 1) phai = round(sin(sy*0.48+time*4.8)*1)');
// Caller giu runClock (rung song thuoc the gioi game, dung khi pause);
// bong cay khoa pha voi cay qua performance.now o renderTreeReflection (P2).
assert.ok(gameSrc.includes('this.waterRenderer.compositeRippledScanlines(ctx, 0, virtH, this.runClock,'), 'caller rung song phai giu runClock');

console.log('check_sprite_cook_p8: OK (1 nguon gio chung + dong nhat so hoc voi cong thuc cu)');
