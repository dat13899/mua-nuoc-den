// Bench tam (do luong, khong gate): chi phi JS + so lenh ve cua renderNightGlows
// dem 60 quai (co affix) va zombie.render — phan moi/chua duoc check_graphics_perf
// soi. Chay: ./node_modules/.bin/esbuild scripts/bench_night_glow.ts --bundle
// --platform=node --format=esm --outfile=/tmp/bench_night_glow.mjs && node /tmp/bench_night_glow.mjs
import { ZombieType } from '../src/types';
import { Zombie } from '../src/zombie';
import { renderNightGlows } from '../src/render_passes';

const counts = { drawImage: 0, fillRect: 0 };
const gradientStub = { addColorStop(_o: number, _c: string) {} };
function stubCtx(): any {
  return new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === 'drawImage') return (..._a: unknown[]) => { counts.drawImage++; };
        if (prop === 'fillRect') return (..._a: unknown[]) => { counts.fillRect++; };
        if (prop === 'canvas') return stubCanvas();
        if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => gradientStub;
        if (prop === 'createPattern') return () => null;
        if (prop === 'measureText') return () => ({ width: 0 });
        if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
        return () => undefined;
      },
      set() { return true; },
    }
  );
}
function stubCanvas(): any {
  const c: any = { width: 64, height: 64, style: {} };
  c.getContext = () => stubCtx();
  return c;
}
(globalThis as any).document = { createElement: (_tag: string) => stubCanvas(), getElementById: () => stubCanvas() };
(globalThis as any).HTMLCanvasElement = class {};
(globalThis as any).window = { innerWidth: 1280, innerHeight: 800 };
(globalThis as any).localStorage = { getItem: () => null, setItem: () => undefined };

const ctx: any = stubCtx();
const fakeImg: any = { complete: true, naturalWidth: 112 };
const fakeSheet: any = { img: fakeImg, frameW: 28, frameH: 28, cols: 4, rows: 1, tints: { white: fakeImg } };
const fakeAssets: any = {
  getPixelZombieSheet: () => fakeSheet,
  getPixelAffixSheet: () => fakeSheet,
};

const types = [ZombieType.WALKER, ZombieType.RUNNER, ZombieType.TANK, ZombieType.EXPLODER, ZombieType.SPITTER, ZombieType.STALKER, ZombieType.SWIMMER, ZombieType.CHARGER];
const zombies: Zombie[] = [];
for (let i = 0; i < 60; i++) {
  const z = new Zombie(i, 1000 + (i % 10) * 40, 1000 + Math.floor(i / 10) * 40, types[i % types.length]);
  z.animClock = i * 0.37;
  if (i % 4 === 0) z.affix = (['SHOCK', 'BLAZING', 'ARMORED', 'VAMPIRIC'] as const)[(i / 4) % 4 | 0] as any;
  zombies.push(z);
}
const deps: any = {
  serpent: null, stranger: null,
  wisps: { list: [] }, maLai: [],
  zombies, runClock: 10, assets: fakeAssets,
  player: { x: 1000, y: 900 }, bloodMoon: false,
  isVisible: () => true, hasPurse: () => false, elevationAt: () => 0,
};

function bench(name: string, fn: () => void, frames = 300): number {
  fn();
  counts.drawImage = 0; counts.fillRect = 0;
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) fn();
  const ms = (performance.now() - t0) / frames;
  console.log(`${name}: ${ms.toFixed(3)} ms/khung | drawImage ~${(counts.drawImage / frames).toFixed(0)}/khung, fillRect ~${(counts.fillRect / frames).toFixed(0)}/khung`);
  return ms;
}

bench('renderNightGlows (dem, 60 quai, 15 affix)', () => renderNightGlows(ctx, 0, 0, 1280, 800, deps));
deps.bloodMoon = true;
bench('renderNightGlows (TRANG MAU, 60 quai, 15 affix)', () => renderNightGlows(ctx, 0, 0, 1280, 800, deps));
deps.bloodMoon = false;
bench('zombie.render x60 (ngay, co affix)', () => {
  for (const z of zombies) z.render(ctx, { x: 1000, y: 900 }, fakeAssets);
});
// Phan chieu nuoc: game ve lai MOI quai nhin thay vao buffer moi khung
// (khong cap nhu cay=8, vat=12). Do chi phi 60 vs cap 16 con gan nhat.
bench('zombie.renderReflection x60 (khong cap)', () => {
  for (const z of zombies) z.renderReflection(ctx, fakeAssets);
});
bench('zombie.renderReflection x16 (cap 16)', () => {
  for (let i = 0; i < 16; i++) zombies[i].renderReflection(ctx, fakeAssets);
});
console.log('bench_night_glow OK');
