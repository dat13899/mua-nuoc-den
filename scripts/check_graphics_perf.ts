// Harness do chi phi ve cua cac he do hoa moi (Node, khong can trinh duyet that).
// Node strip-only khong chay duoc enum trong src/types.ts nen phai bundle bang esbuild
// (co san trong repo qua vite) roi chay bundle:
//   ./node_modules/.bin/esbuild scripts/check_graphics_perf.ts --bundle --platform=node --format=esm --outfile=/tmp/gfx_perf.mjs && node /tmp/gfx_perf.mjs
// Dung stub canvas/DOM toi thieu: ctx la Proxy no-op nen so ms do duoc la chi phi logic +
// so lenh ve (khong phai raster that tren GPU). Dung de so sanh truoc/sau va giua 3 muc
// chat luong o cung mot may; so tuyet doi tren trinh duyet that se cao hon, muc tieu
// van la <= 7 ms/khung o muc Vua, viewHeight 270.
import assert from 'node:assert/strict';
import { DayCycle } from '../src/day_cycle';
import { Weather } from '../src/weather';
import { Atmosphere } from '../src/atmosphere';
import { Camera } from '../src/camera';
import { qualityGates, leafCountFor } from '../src/graphics_quality';

const gradientStub = { addColorStop(_o: number, _c: string) {} };
function stubCtx(): any {
  return new Proxy(
    {},
    {
      get(_t, prop) {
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
// 4. Bang tong hop muc tieu
console.log('---');
console.log(`Tong uoc tinh (weather+atmo) Vua: ${(results.weatherUpdate + results.weatherScreen + results.weatherWorld + results.atmo_VUA).toFixed(3)} ms/khung (stub ctx, chua tinh raster that)`);
console.log(`Tong uoc tinh (weather+atmo) Thap: ${(results.weatherUpdate + results.weatherScreen + results.weatherWorld + results.atmo_THAP).toFixed(3)} ms/khung`);
console.log(`Tong uoc tinh (weather+atmo) Cao: ${(results.weatherUpdate + results.weatherScreen + results.weatherWorld + results.atmo_CAO).toFixed(3)} ms/khung`);
console.log('graphics_perf OK (muc tieu trinh duyet that: ve <= 7 ms/khung o Vua, viewHeight 270)');
