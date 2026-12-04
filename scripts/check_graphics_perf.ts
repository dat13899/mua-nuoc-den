// Harness do chi phi ve cua cac he do hoa moi (Node, khong can trinh duyet that).
// Node strip-only khong chay duoc enum trong src/types.ts nen phai bundle bang esbuild
// (co san trong repo qua vite) roi chay bundle:
//   ./node_modules/.bin/esbuild scripts/check_graphics_perf.ts --bundle --platform=node --format=esm --outfile=/tmp/gfx_perf.mjs && node /tmp/gfx_perf.mjs
// Lenh tren da duoc wire vao `npm run check` (package.json, cuoi chuoi check)
// nen chay check la chay luon bench nay; khong chay rieng le nua.
// Dung stub canvas/DOM toi thieu: ctx la Proxy no-op nen so ms do duoc la chi phi logic +
// so lenh ve (khong phai raster that tren GPU). Dung de so sanh truoc/sau va giua 3 muc
// chat luong o cung mot may; so tuyet doi tren trinh duyet that se cao hon, muc tieu
// van la <= 7 ms/khung o muc Vua, viewHeight 270.
import assert from 'node:assert/strict';
import { DayCycle } from '../src/day_cycle';
import { Weather } from '../src/weather';
import { Atmosphere } from '../src/atmosphere';
import { TallGrass } from '../src/grass';
import type { Clump } from '../src/grass';
import { Camera } from '../src/camera';
import { qualityGates, leafCountFor } from '../src/graphics_quality';
import { FpsCounter } from '../src/fps_counter';
import { LightingSystem } from '../src/lighting';
import { DepthQueue } from '../src/depth_renderer';
import { WaterReflectionRenderer } from '../src/water_renderer';
import { ZombieType } from '../src/types';
import { Zombie } from '../src/zombie';

// 0. Bo dem FPS: chay dung o 60 Hz, 10 Hz, va ~143 khi khung chi 7 ms (logic+ve);
//    mot khung giat 400 ms giua dong 60 Hz khong duoc keo so xuong qua 1 giay.
{
  const feed = (c: FpsCounter, gaps: number[], start = 1000) => {
    let t = start;
    for (const g of gaps) {
      t += g;
      c.tick(t);
    }
    return c;
  };
  const steady = (gap: number, n: number) => new Array(n).fill(gap);
  let c = feed(new FpsCounter(), steady(1000 / 60, 120));
  console.log(`fps_counter 60Hz: ${c.fps} FPS (khung ${c.frameMs.toFixed(2)}ms)`);
  assert.ok(c.fps >= 58 && c.fps <= 62, '60Hz phai hien 58-62 FPS');
  c = feed(new FpsCounter(), steady(100, 60));
  console.log(`fps_counter 10Hz: ${c.fps} FPS (khung ${c.frameMs.toFixed(2)}ms)`);
  assert.ok(c.fps >= 9 && c.fps <= 11, '10Hz phai hien 9-11 FPS');
  c = feed(new FpsCounter(), steady(7, 120));
  console.log(`fps_counter khung 7ms (logic+ve): ${c.fps} FPS ~ 1000/7`);
  assert.ok(c.fps >= 135 && c.fps <= 150, 'khung 7ms phai hien ~143 FPS');
  c = feed(new FpsCounter(), [...steady(1000 / 60, 60), 400, ...steady(1000 / 60, 30)]);
  console.log(`fps_counter sau 1 giat 400ms + 30 khung 60Hz: ${c.fps} FPS`);
  assert.ok(c.fps >= 50, 'sau giat 400ms, 30 khung sau phai hoi lai >=50 FPS');
  // Bo dem CU (cua so 0,5 s reset): cung trace giat do hien bao nhieu? -> chung minh benh cu.
  const oldCounter = (gaps: number[]) => {
    let frames = 0;
    let accum = 0;
    let shown = 60;
    for (const g of gaps) {
      frames++;
      accum += g / 1000;
      if (accum >= 0.5) {
        shown = Math.max(1, Math.round(frames / accum));
        frames = 0;
        accum = 0;
      }
    }
    return shown;
  };
  const hitchTrace = [...steady(1000 / 60, 6), 400, ...steady(1000 / 60, 6)];
  console.log(`bo dem CU voi 1 giat 400ms trong cua so 0,5s: ${oldCounter(hitchTrace)} FPS (benh cu: giat chiem tron cua so)`);
  assert.ok(oldCounter(hitchTrace) <= 20, 'bo dem cu phai sup xuong <=20 FPS sau giat 400ms');
  console.log(`bo dem CU chay deu 60Hz: ${oldCounter(steady(1000 / 60, 120))} FPS (cong thuc cu dung khi khong giat)`);
}

// Audit 6.9: dem drawImage tren stub ctx — bench phai ke ca so lenh ve chu
// khong chi logic JS (so lenh ve moi la thu ton tren trinh duyet that).
const drawImageCount = { n: 0 };
const gradientStub = { addColorStop(_o: number, _c: string) {} };
function stubCtx(): any {
  return new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === 'drawImage') return (..._a: unknown[]) => { drawImageCount.n++; };
        if (prop === 'canvas') return stubCanvas();
        if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => gradientStub;
        if (prop === 'createPattern') return () => null;
        if (prop === 'measureText') return () => ({ width: 0 });
        if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
        return () => undefined;
      },
      set() {
        return true;
      },
    }
  );
}
function stubCanvas(): any {
  const c: any = { width: 480, height: 270, style: {} };
  c.getContext = () => stubCtx();
  return c;
}
(globalThis as any).document = { createElement: (_tag: string) => stubCanvas(), getElementById: () => stubCanvas() };
(globalThis as any).window = { innerWidth: 1280, innerHeight: 800 };
(globalThis as any).localStorage = { getItem: () => null, setItem: () => undefined };

const ctx: any = stubCtx();
const cam = new Camera(1280, 800);
cam.x = 2400;
cam.y = 1200;

function bench(name: string, fn: () => void, frames = 300): number {
  fn();
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) fn();
  const ms = (performance.now() - t0) / frames;
  console.log(`${name}: ${ms.toFixed(3)} ms/khung (${frames} khung, stub ctx)`);
  return ms;
}

const results: Record<string, number> = {};
// 1. DayCycle: doi mau bau troi theo gio (hoang hon do ruc o buoc sau se them keyframe)
{
  const d = new DayCycle(300, 0.45);
  results.dayCycle = bench('day_cycle.update (hoang hon)', () => d.update(1 / 60));
  assert.ok(Number.isFinite(d.state.darkness));
}
// 2. Weather: bao to (intensity 1) — mua nghieng + vong gon + chop
{
  const w = new Weather();
  w.force(1);
  results.weatherUpdate = bench('weather.update (bao, intensity 1)', () => w.update(1 / 60, cam, 480, 270));
  results.weatherScreen = bench('weather.renderScreen (bao)', () => w.renderScreen(ctx, 480, 270));
  results.weatherWorld = bench('weather.renderWorld (vong gon nuoc)', () => w.renderWorld(ctx, () => 0.1));
  assert.ok((w as any).drops.length > 200, 'bao phai co >200 giot mua');
  // R-E#2: mua bake tile — renderScreen o bao chi con ~10 drawImage/khung
  // (3 lop x 2-4 blit wrap) thay vi ~340 (1 drawImage/giot).
  drawImageCount.n = 0;
  for (let i = 0; i < 100; i++) w.renderScreen(ctx, 480, 270);
  const rainDraws = drawImageCount.n / 100;
  console.log(`  weather.renderScreen (bao): ~${rainDraws.toFixed(0)} drawImage/khung`);
  assert.ok(rainDraws >= 2 && rainDraws <= 16, 'R-E#2: mua bao phai <=16 drawImage/khung (tile cuon, khong ve tung giot)');
}
// 3. Atmosphere: suong sang + la rung + dom dom, moi muc chat luong
for (const q of ['THAP', 'VUA', 'CAO'] as const) {
  const a = new Atmosphere();
  const leaves = leafCountFor(q, 26);
  results[`atmo_${q}`] = bench(`atmosphere.update+render (sang som, la=${leaves}, ${q})`, () => {
    a.update(1 / 60, 480, 270, cam, 1, 0, false);
    a.renderScreen(ctx, 480, 270, cam, 10, 0.5, 1, 0);
    a.renderWorld(ctx, 2000, 1000, 960, 540, 10, 1, () => 0.1);
  });
  assert.ok(qualityGates(q).bloom >= 0);
}
// R-E#3: co tran 240 cum/khung + suong thua gap doi (hang 36 -> 72 world,
// puff cao 28 -> 56 de van phu kin).
{
  const tg = new TallGrass(2400, 1800, () => true);
  const standing: Clump[] = [];
  tg.collectStanding(0, 0, 1920, 1080, () => false, standing);
  console.log(`  tall grass (co day 1920x1080): ${standing.length} cum/khung`);
  assert.ok(standing.length >= 200 && standing.length <= 280, 'R-E#3: co day phai thin ve ~240 cum/khung');
  const a = new Atmosphere();
  drawImageCount.n = 0;
  a.renderWorld(ctx, 2000, 1000, 960, 540, 10, 1, () => 0.1);
  console.log(`  atmosphere mist (toan nuoc): ${drawImageCount.n} drawImage/khung`);
  assert.ok(drawImageCount.n >= 60 && drawImageCount.n <= 90, 'R-E#3: suong toan nuoc phai ~80 drawImage/khung (hang 72 world, cu 136)');
}
// 4. Audit 6.9: cac duong dat that su — lighting, depth queue, water reflection.
// Truoc day check chi bench day_cycle/weather/atmosphere (tong Vua 0,204ms) nen
// so do khong lien quan gi toi ngan sach ve <=7ms/khung tren trinh duyet that.
{
  // 4a. LightingSystem.render — dem, 60 quai, 20 dan, 40 tuong, 10 vung lua,
  // 8 lua trai, 12 den nho. Dem ca drawImage tren lightCtx (punchRadialLight)
  // lan mainCtx (composite + cone).
  const lighting = new LightingSystem();
  lighting.ambientDarkness = 0.8;
  const playerStub = { x: 2400, y: 1200, aimAngle: 0.5, muzzleFlashTimer: 0, isDead: false };
  const terrainStub: any = {
    delta: null, worldWidth: 2400, worldHeight: 1800,
    walls: Array.from({ length: 40 }, (_, i) => ({ x: 2000 + (i % 8) * 90, y: 900 + Math.floor(i / 8) * 90, width: 60, height: 20 })),
    fireZones: Array.from({ length: 10 }, (_, i) => ({ x: 2100 + i * 50, y: 1000 + (i % 3) * 60, radius: 40, duration: 5 })),
    uplinkZones: [], orbitalStrikes: [], shockPylons: [], turrets: [], supplyCrates: [],
    barrels: Array.from({ length: 12 }, (_, i) => ({ x: 2200 + i * 30, y: 1150, isExploded: false })),
  };
  const zombiesStub: any[] = Array.from({ length: 60 }, (_, i) => ({
    x: 2300 + (i % 10) * 40, y: 1100 + Math.floor(i / 10) * 40, isDead: false,
    type: i % 7 === 0 ? ZombieType.BOSS : i % 5 === 0 ? ZombieType.EXPLODER : ZombieType.WALKER,
  }));
  const bulletsStub: any[] = Array.from({ length: 20 }, (_, i) => ({ x: 2350 + i * 10, y: 1180, isDead: false, isFlame: i % 4 === 0 }));
  const campfires = Array.from({ length: 8 }, (_, i) => ({ x: 2200 + i * 40, y: 1050 }));
  const smallLights = Array.from({ length: 12 }, (_, i) => ({ x: 2250 + i * 30, y: 1250 }));
  drawImageCount.n = 0;
  results.lighting = bench('lighting.render (dem, 60 quai, 20 dan)', () =>
    lighting.render(ctx, 1280, 800, cam, playerStub, terrainStub, zombiesStub, bulletsStub, false, campfires, smallLights));
  const lightingDraws = drawImageCount.n / 300;
  console.log(`  lighting.render: ~${lightingDraws.toFixed(0)} drawImage/khung`);
  assert.ok(lightingDraws >= 60, 'dem 60 quai phai co >=60 drawImage anh sang/khung (moi nguon sang 1 drawImage)');
  // Audit 5 E#7: khoa tran tren — dem 60 quai khong duoc vuot 200 drawImage/
  // khung (so do 2026-12-01: ~168). Them nguon sang moi phai di kem tang
  // tran co chu y, khong de hoi quy hieu nang lot qua check.
  assert.ok(lightingDraws <= 200, 'E#7: lighting dem 60 quai phai <=200 drawImage/khung');
  // 4b. DepthQueue — 300 item, sort + duyet, kiem tra thu tu dung.
  const dq = new DepthQueue();
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const ys = Array.from({ length: 300 }, () => Math.floor(rnd() * 3600));
  results.depthQueue = bench('depth_queue.sortAndIterate (300 item)', () => {
    dq.begin();
    for (const y of ys) dq.push(y, 10, null);
    dq.sortAndIterate(() => undefined);
  });
  // Audit 6.13: bench day push CUNG 300 item moi khung (canh tinh) — chi khung
  // dau sort that, cac khung sau dung cache (so sanh O(n)). bench() goi fn()
  // 1 lan khoi dong + 300 lan do nen sortsRun phai = 1, sortsSkipped = 300.
  console.log(`  depth_queue cache: sort that ${dq.sortsRun} lan, dung cache ${dq.sortsSkipped} lan (canh tinh)`);
  assert.equal(dq.sortsRun, 1, '6.13: 301 khung giong nhau chi duoc sort that 1 lan');
  assert.equal(dq.sortsSkipped, 300, '6.13: 300 khung giong nhau phai dung cache');
  {
    // Doi 1 sortY -> phai sort lai, thu tu van dung.
    const ysMoved = [...ys];
    ysMoved[0] += 1;
    dq.begin();
    for (const y of ysMoved) dq.push(y, 10, null);
    const seenMoved: number[] = [];
    dq.sortAndIterate((it) => seenMoved.push(it.sortY));
    assert.equal(dq.sortsRun, 2, '6.13: doi 1 sortY phai sort lai');
    assert.equal(seenMoved.length, 300, '6.13: sau sort lai phai duyet du 300 item');
    for (let i = 1; i < seenMoved.length; i++) assert.ok(seenMoved[i] >= seenMoved[i - 1], '6.13: sau sort lai thu tu phai dung');
    // Khung sau giong het khung vua sort -> lai dung cache.
    dq.begin();
    for (const y of ysMoved) dq.push(y, 10, null);
    dq.sortAndIterate(() => undefined);
    assert.equal(dq.sortsRun, 2, '6.13: khung lap lai sau sort phai dung cache');
    assert.equal(dq.sortsSkipped, 301, '6.13: dem skip phai tang sau khung lap lai');
  }
  {
    dq.begin();
    for (const y of ys) dq.push(y, 10, null);
    const seen: number[] = [];
    dq.sortAndIterate((it) => seen.push(it.sortY));
    assert.equal(seen.length, 300, 'depth queue phai duyet du 300 item');
    for (let i = 1; i < seen.length; i++) assert.ok(seen[i] >= seen[i - 1], 'depth queue phai sap theo sortY tang dan');
  }
  // 4c. WaterReflectionRenderer.compositeRippledScanlines o 405 (1440x810 world):
  // Audit 6.14: nua do phan giai doc — gop hang/goi; P15 phase 1 tang step
  // len 8 (SCENE_MUL=2: buffer 1440x810, maxScreenY=810, step=8 -> 810/8
  // ~102 goi). Luot soft tat o 405 trong game (xem check_water_reflection)
  // nen bench goi soft=false nhu game that.
  // P15 phase 1: don vi sau Scene 2x (SCENE_MUL=2): buffer 1440x810,
  // maxScreenY=810, step=8 (xem water_renderer.ts) — van ~102 goi.
  const wr = new WaterReflectionRenderer(1440, 810);
  drawImageCount.n = 0;
  results.waterRefl = bench('water.compositeRippledScanlines (405)', () => wr.compositeRippledScanlines(ctx, 0, 810, 1.23, false));
  const reflDraws = drawImageCount.n / 300;
  console.log(`  water reflection 405: ~${reflDraws.toFixed(0)} drawImage/khung`);
  assert.ok(reflDraws >= 95 && reflDraws <= 110, 'phan chieu nuoc 405 phai co ~102 drawImage/khung (gop 4 hang)');
  // R-E#1: zoom mac dinh virtH=270 (SCENE_MUL=2: buffer 960x540, maxScreenY=540)
  // — cu step=1 -> 270 luot chinh + 135 luot soft = 405 drawImage/khung,
  // gap 4x nguong E#7 ma khong check nao soi.
  // Sau fix (step toi thieu 4, P15 phase 1): ~135 chinh + ~68 soft = ~203, khoa 190-210.
  // Thu hep theo hang nuoc that (waterYRange) phai bot tiep: nuoc chi
  // 100 hang trong 270 -> ~50 chinh + ~25 soft.
  // P15 phase 1: don vi sau Scene 2x (SCENE_MUL=2): buffer 960x540,
  // maxScreenY=540, step=4 — van ~203 goi; thu hep 200 hang -> ~75 goi.
  {
    const wr270 = new WaterReflectionRenderer(960, 540);
    drawImageCount.n = 0;
    results.waterRefl270 = bench('water.compositeRippledScanlines (270)', () => wr270.compositeRippledScanlines(ctx, 0, 540, 1.23, true));
    const refl270 = drawImageCount.n / 300;
    console.log(`  water reflection 270: ~${refl270.toFixed(0)} drawImage/khung`);
    assert.ok(refl270 >= 190 && refl270 <= 210, 'R-E#1: phan chieu nuoc 270 phai co ~203 drawImage/khung (step toi thieu 2)');
    drawImageCount.n = 0;
    for (let i = 0; i < 300; i++) wr270.compositeRippledScanlines(ctx, 0, 540, 1.23, true, { min: 200, max: 400 });
    const reflNarrow = drawImageCount.n / 300;
    console.log(`  water reflection 270 (nuoc 200 hang): ~${reflNarrow.toFixed(0)} drawImage/khung`);
    assert.ok(reflNarrow >= 60 && reflNarrow <= 85, 'R-E#1: thu hep theo hang nuoc that phai bot drawImage (100 hang -> ~75)');
  }
  // 4d. Audit 6.12: dem drawImage moi zombie — ket luan BO QUA gom bay.
  // Than zombie da chi 1 drawImage/con qua sheet dung chung (atlas):
  // Canvas 2D khong co drawMany/instancing; gop bay vao offscreen canvas
  // van ton du N drawImage + them 1 blit nen cham hon, khong nhanh hon.
  // Gom 3 bien the pho bien nhat cung khong bot duoc drawImage vi moi con
  // khac vi tri/khung di/flip. Bench nay khoa hanh vi: 1 drawImage/con.
  (globalThis as any).HTMLCanvasElement = class {};
  const fakeSheetImg: any = { complete: true, naturalWidth: 112 };
  const fakeSheet: any = {
    img: fakeSheetImg,
    frameW: 28,
    frameH: 28,
    cols: 4,
    rows: 1,
    tints: { white: fakeSheetImg, ice: fakeSheetImg, fire: fakeSheetImg },
  };
  const fakeAssets: any = { getPixelZombieSheet: () => fakeSheet };
  const countZombieDraws = (z: Zombie): number => {
    drawImageCount.n = 0;
    z.render(ctx, { x: 1000, y: 900 }, fakeAssets);
    return drawImageCount.n;
  };
  for (const t of [ZombieType.WALKER, ZombieType.TANK, ZombieType.SPITTER]) {
    const z = new Zombie(1, 1000, 1000, t);
    z.animClock = 1.3;
    const d = countZombieDraws(z);
    console.log(`  zombie ${t}: ${d} drawImage/con (than sheet, khong tint/flash)`);
    assert.equal(d, 1, '6.12: zombie thuong phai chi 1 drawImage than/con');
  }
  {
    // Bay 60 con WALKER pha di bo khac nhau: 60 drawImage (1/con), khong gom duoc.
    drawImageCount.n = 0;
    for (let i = 0; i < 60; i++) {
      const z = new Zombie(i, 1000 + (i % 10) * 40, 1000 + Math.floor(i / 10) * 40, ZombieType.WALKER);
      z.animClock = i * 0.37;
      z.render(ctx, { x: 1000, y: 900 }, fakeAssets);
    }
    console.log(`  bay 60 WALKER: ${drawImageCount.n} drawImage (1/con — Canvas2D khong co instancing)`);
    assert.equal(drawImageCount.n, 60, '6.12: bay 60 zombie phai 60 drawImage than (1/con, da toi thieu)');
  }
}
// 5. Bang tong hop muc tieu

console.log('---');
console.log(`Tong uoc tinh (weather+atmo) Vua: ${(results.weatherUpdate + results.weatherScreen + results.weatherWorld + results.atmo_VUA).toFixed(3)} ms/khung (stub ctx, chua tinh raster that)`);
console.log(`Duong dat that su (stub ctx, logic + so lenh ve): lighting ${results.lighting.toFixed(3)} + depthQueue ${results.depthQueue.toFixed(3)} + waterRefl405 ${results.waterRefl.toFixed(3)} ms/khung — cong vao tong tren moi ra ngan sach ve gan dung; so tuyet doi tren trinh duyet that se cao hon do raster that`);
console.log(`Tong uoc tinh (weather+atmo) Thap: ${(results.weatherUpdate + results.weatherScreen + results.weatherWorld + results.atmo_THAP).toFixed(3)} ms/khung`);
console.log(`Tong uoc tinh (weather+atmo) Cao: ${(results.weatherUpdate + results.weatherScreen + results.weatherWorld + results.atmo_CAO).toFixed(3)} ms/khung`);
console.log('graphics_perf OK (muc tieu trinh duyet that: ve <= 7 ms/khung o Vua, viewHeight 270)');
