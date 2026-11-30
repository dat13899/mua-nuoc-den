// Gun preview at true game scale. Bundle + run with: npm run preview:folk.
// Imports the REAL drawGunFlat + Pix.finish (the strip-only check runner
// cannot import sprite_gen), so this proves the held guns with zero copied
// logic. Writes /tmp/folk-player-guns.png: PISTOL / SHOTGUN / RIFLE flat,
// finished, downsampled 2:1 to virtual pixels and upscaled 8x on grass,
// next to the idle player frame for scale.
import { writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { Pix } from '../src/sprite_kit.ts';
import { drawGunFlat, GUN_W, GUN_H } from '../src/sprite_gen.ts';
import { FOLK, FOLK_PAL, folkFrameMap, folkPose } from '../src/folk_pixelmap.ts';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const W = 424;
const H = 440;
const png = new PNG({ width: W, height: H });
for (let i = 0; i < W * H * 4; i += 4) {
  png.data[i] = 0x6f;
  png.data[i + 1] = 0x9a;
  png.data[i + 2] = 0x4a;
  png.data[i + 3] = 255;
}
const putPx = (x: number, y: number, r: number, g: number, b: number) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  png.data[i] = r;
  png.data[i + 1] = g;
  png.data[i + 2] = b;
  png.data[i + 3] = 255;
};
const putBlock = (x: number, y: number, s: number, r: number, g: number, b: number) => {
  for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < s; xx++) putPx(x + xx, y + yy, r, g, b);
};
const speckle = (ox: number, oy: number, w: number, h: number, seed: number) => {
  const r = rng(seed);
  for (let k = 0; k < 60; k++) {
    const vx = Math.floor(r() * (w / 8));
    const vy = Math.floor(r() * (h / 8));
    const dark = r() < 0.6;
    putBlock(ox + vx * 8, oy + vy * 8, 8, dark ? 0x5d : 0x7f, dark ? 0x8a : 0xae, dark ? 0x3c : 0x56);
  }
};
/** A finished buffer downsampled 2:1 (live pipeline) and drawn at `scale` (8x hero, 4x game size). */
const drawBuf = (buf: Uint32Array, bw: number, bh: number, ox: number, oy: number, scale = 8) => {
  for (let vy = 0; vy < bh / 2; vy++)
    for (let vx = 0; vx < bw / 2; vx++) {
      const v = buf[vy * 2 * bw + vx * 2];
      if (!v) continue;
      putBlock(ox + vx * scale, oy + vy * scale, scale, v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff);
    }
};

// Idle player (VANGUARD row 1 f 0) at 8x, for scale. The folk sheet skips
// finish() (the outline is in the map), so the preview must skip it too.
{
  const pal = FOLK_PAL.VANGUARD;
  const map = folkFrameMap(FOLK.VANGUARD, folkPose(0, 1));
  const g = new Pix(32, 64);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 32; x++) {
      const ch = map[y][x];
      if (ch !== '.') g.px(x, y, pal[ch]);
    }
  speckle(8, 8, 128, 256, 7);
  drawBuf(g.buf, 32, 64, 8, 8);
}
// PISTOL / SHOTGUN / RIFLE flat at 8x.
['PISTOL', 'SHOTGUN', 'RIFLE'].forEach((type, k) => {
  const g = new Pix(GUN_W, GUN_H);
  drawGunFlat(g, type);
  g.finish();
  const ox = 184;
  const oy = 8 + k * 96;
  speckle(ox, oy, 224, 88, 20 + k);
  drawBuf(g.buf, GUN_W, GUN_H, ox, oy);
});
// All four operators idle at 4x (true game size on a 1080p screen): the face
// must read fully open under every headgear, eyes 1px dark dots.
(Object.keys(FOLK) as (keyof typeof FOLK)[]).forEach((id, k) => {
  const pal = FOLK_PAL[id];
  const map = folkFrameMap(FOLK[id], folkPose(0, 1));
  const g = new Pix(32, 64);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 32; x++) {
      const ch = map[y][x];
      if (ch !== '.') g.px(x, y, pal[ch]);
    }
  const ox = 8 + k * 104;
  const oy = 304;
  speckle(ox, oy, 64, 128, 40 + k);
  drawBuf(g.buf, 32, 64, ox, oy, 4);
});
const OUT = '/tmp/folk-player-guns.png';
writeFileSync(OUT, PNG.sync.write(png));
console.log('png: ' + OUT + ' ' + W + 'x' + H + ' (held guns at game scale)');
