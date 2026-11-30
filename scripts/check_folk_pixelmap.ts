// Self-check for the hand-placed player pixel maps (Stardew pilot, player redo).
// Run: npm run check. Validates the 20x26 design maps, the 2x-upscaled 40x52
// composed frames (palette, 2x2-block invariant, eyes/hands/portrait crop) and
// exports the finished VANGUARD sheet + a game-scale composite on grass.
// The composite reproduces the live pipeline: finish() (mirrored here from
// Pix.finish - the runner cannot import sprite_kit/sprite_gen under Node type
// stripping, so the loop is copied and the DELTA_FINISH constants are imported
// from palette.ts), then a 2:1 nearest downsample to virtual pixels, then 4x
// nearest upscale, on textured grass. If it looks wrong here, it looks wrong live.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { DELTA_FINISH } from '../src/palette.ts';
import { FOLK, FOLK_PAL, FOLK_TEMPLATE, folkFrameMap, folkPose } from '../src/folk_pixelmap.ts';
import type { OperatorId } from '../src/types.ts';

const OPS = Object.keys(FOLK) as OperatorId[];
const PAL_CHARS = 'SsALKPEHY';

/** Pack '#rrggbb' the way sprite_kit.val does (ABGR in a Uint32). */
function val(hex: string): number {
  const n = parseInt(hex.slice(1, 7), 16);
  return ((0xff << 24) | ((n & 0xff) << 16) | (n & 0xff00) | ((n >> 16) & 0xff)) >>> 0;
}

/** Mirror of Pix.finish() (sprite_kit.ts): rim light, underside shade, outline. */
function finishBuf(buf: Uint32Array, w: number, h: number): void {
  const src = buf.slice();
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src[y * w + x]);
  const sh = (c: number, f: number, blue = 0): number => {
    const r = Math.min(255, Math.round((c & 0xff) * f));
    const g = Math.min(255, Math.round(((c >> 8) & 0xff) * f));
    const b = Math.min(255, Math.round(((c >> 16) & 0xff) * f + blue));
    return ((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = src[y * w + x];
      if (c) {
        if (!at(x, y - 1)) buf[y * w + x] = sh(c, DELTA_FINISH.rimTop);
        else if (!at(x - 1, y)) buf[y * w + x] = sh(c, DELTA_FINISH.rimLeft);
        else if (!at(x, y + 1) || !at(x + 1, y)) buf[y * w + x] = sh(c, DELTA_FINISH.shade);
      } else {
        const n = at(x, y + 1) || at(x, y - 1) || at(x - 1, y) || at(x + 1, y);
        if (n) buf[y * w + x] = sh(n, DELTA_FINISH.outline, DELTA_FINISH.outlineBlue);
      }
    }
}

/** Finished 40x52 frame buffer for an operator/pose, exactly as makeSheet builds it. */
function finishedFrame(id: OperatorId, row: number, f: number): Uint32Array {
  const pal = FOLK_PAL[id];
  const map = folkFrameMap(FOLK[id], folkPose(f, row));
  const buf = new Uint32Array(40 * 52);
  for (let y = 0; y < 52; y++)
    for (let x = 0; x < 40; x++) {
      const ch = map[y][x];
      if (ch !== '.') buf[y * 40 + x] = val(pal[ch]);
    }
  finishBuf(buf, 40, 52);
  return buf;
}

// Template shape: 26 rows x 20 chars, only palette chars.
assert.equal(FOLK_TEMPLATE.length, 26, 'template: 26 rows');
for (let y = 0; y < 26; y++) {
  assert.equal(FOLK_TEMPLATE[y].length, 20, 'template row ' + y + ': 20 chars');
  for (const ch of FOLK_TEMPLATE[y]) assert.ok(ch === '.' || PAL_CHARS.includes(ch), 'template char ' + ch + ' in palette');
}

const colorCounts: Record<string, number[]> = {};
for (const id of OPS) {
  const pal = FOLK_PAL[id];
  const hexes = new Set(Object.values(pal));
  assert.ok(hexes.size <= 8, id + ': palette <= 8 colours, got ' + hexes.size);
  for (const h of hexes) {
    assert.notEqual(h.toLowerCase(), '#000000', id + ': no pure black');
    assert.notEqual(h.toLowerCase(), '#ffffff', id + ': no pure white');
  }
  colorCounts[id] = [];
  for (let row = 0; row < 2; row++) {
    for (let f = 0; f < 8; f++) {
      const pose = folkPose(f, row);
      const map = folkFrameMap(FOLK[id], pose);
      const tag = id + ' row' + row + ' f' + f;
      assert.equal(map.length, 52, tag + ': 52 rows');
      const used = new Set<string>();
      for (let y = 0; y < 52; y++) {
        assert.equal(map[y].length, 40, tag + ' row ' + y + ': 40 chars');
        for (let x = 0; x < 40; x++) {
          const ch = map[y][x];
          assert.ok(ch === '.' || ch in pal, tag + ': char ' + ch + ' in palette');
          if (ch !== '.') used.add(pal[ch]);
        }
      }
      assert.ok(used.size <= 8, tag + ': <= 8 colours, got ' + used.size);
      colorCounts[id].push(used.size);
      // 2x2-block invariant: every design pixel survived the upscale whole,
      // so the live 2:1 downsample cannot drop half a feature by phase.
      for (let dy = 0; dy < 26; dy++)
        for (let dx = 0; dx < 20; dx++) {
          const c = map[dy * 2][dx * 2];
          assert.equal(map[dy * 2][dx * 2 + 1], c, tag + ': block (' + dx + ',' + dy + ') top row');
          assert.equal(map[dy * 2 + 1][dx * 2], c, tag + ': block (' + dx + ',' + dy + ') left col');
          assert.equal(map[dy * 2 + 1][dx * 2 + 1], c, tag + ': block (' + dx + ',' + dy + ') bottom-right');
        }
      // Nothing below the foot row: the frame keeps 6px clear under the feet.
      for (let y = 48; y < 52; y++) assert.ok(!/[^.]/.test(map[y]), tag + ': rows 48-51 empty');
      // Boots present on/under row 47 (a lifted foot sits higher).
      assert.ok(/[E]/.test(map[46]) || /[E]/.test(map[47]) || /[E]/.test(map[45]), tag + ': boots present');
      // Eyes: two 2x1-design blocks -> 4 wide x 2 tall sheet blocks at
      // (12-15,12-13) and (18-21,12-13), shifted by lean (x2 sheet) / bob
      // (x2 sheet). One design row is two sheet rows: blink puts the lid
      // ('S') on the eye rows and the lash ('s') on the row below; hurt
      // squeezes both rows shut ('s'). The row below the eye is template
      // cheek/mouth in the normal case, so it is only asserted for blink/hurt.
      const lean = (pose.lean ?? 0) * 2;
      const bob = pose.bob * 2;
      const eyeY = 12 + bob;
      for (const ex of [12 + lean, 18 + lean]) {
        for (let dx = 0; dx < 4; dx++) {
          const lid = pose.blink ? 'S' : pose.hurt ? 's' : 'Y';
          assert.equal(map[eyeY][ex + dx], lid, tag + ': eye top at (' + (ex + dx) + ',' + eyeY + ')');
          assert.equal(map[eyeY + 1][ex + dx], lid, tag + ': eye bottom at (' + (ex + dx) + ',' + (eyeY + 1) + ')');
          if (pose.blink || pose.hurt) {
            assert.equal(map[eyeY + 2][ex + dx], 's', tag + ': eye lash at (' + (ex + dx) + ',' + (eyeY + 2) + ')');
            assert.equal(map[eyeY + 3][ex + dx], 's', tag + ': eye lash at (' + (ex + dx) + ',' + (eyeY + 3) + ')');
          }
        }
      }
      if (pose.hurt) {
        assert.equal(map[16 + bob][12 + lean], 'E', tag + ': hurt bruise left');
        assert.equal(map[16 + bob][22 + lean], 'E', tag + ': hurt bruise right');
      }
      // Front hand holds the gun mount: skin at (29, 26), shifted by lean/bob.
      if (!pose.dash) {
        assert.equal(map[26 + bob][29 + lean], 'S', tag + ': front hand skin at (29,26)');
      } else {
        // Dash tucks the arm across the chest: the hand is skin somewhere on rows 26-30.
        let found = false;
        for (let y = 26; y <= 30; y++)
          for (let x = 18; x <= 28; x++) if (map[y] && map[y][x] === 'S') found = true;
        assert.ok(found, tag + ': dash hand skin');
      }
      // Back hand: a skin fist at design x2-3, row 15 -> sheet (4-7, 30-31),
      // shifted by lean+swing/bob. At full forward swing (swing >= 2) its
      // edge reaches the torso and the far arm passes behind the body.
      if (pose.swing < 2) {
        let backHand = false;
        for (let y = 30 + bob; y <= 31 + bob; y++)
          for (let x = 4 + lean + pose.swing * 2; x <= 11 + lean + pose.swing * 2; x++)
            if (map[y] && map[y][x] === 'S') backHand = true;
        assert.ok(backHand, tag + ': back hand skin');
      }
      // Portrait crop: idle frame 0 (row 1, f 0) head/shoulders inside x 4..36, y 0..32.
      if (row === 1 && f === 0) {
        let minX = 40;
        let maxX = -1;
        let minY = 52;
        for (let y = 0; y < 32; y++)
          for (let x = 0; x < 40; x++) {
            if (map[y][x] !== '.') {
              minX = Math.min(minX, x);
              maxX = Math.max(maxX, x);
              minY = Math.min(minY, y);
            }
          }
        assert.ok(minX >= 4, tag + ': portrait minX ' + minX);
        assert.ok(maxX <= 36, tag + ': portrait maxX ' + maxX);
        assert.ok(minY <= 8, tag + ': portrait head top y ' + minY);
        assert.ok(maxX - minX >= 18, tag + ': portrait width ' + (maxX - minX));
        console.log(tag + ': portrait x ' + minX + '..' + maxX + ', head top y ' + minY);
      }
    }
  }
}

// PNG export: finished VANGUARD 16 frames as one 320x104 sheet (same layout as the game sheet).
const OUT = '/tmp/folk-player-vanguard.png';
const png = new PNG({ width: 320, height: 104 });
{
  for (let row = 0; row < 2; row++) {
    for (let f = 0; f < 8; f++) {
      const buf = finishedFrame('VANGUARD', row, f);
      for (let y = 0; y < 52; y++) {
        for (let x = 0; x < 40; x++) {
          const v = buf[y * 40 + x];
          if (!v) continue;
          const px = f * 40 + x;
          const py = row * 52 + y;
          const i = (py * 320 + px) * 4;
          png.data[i] = v & 0xff;
          png.data[i + 1] = (v >> 8) & 0xff;
          png.data[i + 2] = (v >> 16) & 0xff;
          png.data[i + 3] = 255;
        }
      }
    }
  }
}
writeFileSync(OUT, PNG.sync.write(png));
console.log('png: ' + OUT + ' 320x104 (finished sheet)');

// Game-scale composite: every frame downsampled 2:1 to virtual pixels (the
// live pipeline) then 4x nearest on textured grass, plus two 8x hero frames.
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const COMP_OUT = '/tmp/folk-player-vanguard-composite.png';
const CW = 712;
const CH = 464;
const comp = new PNG({ width: CW, height: CH });
{
  for (let i = 0; i < CW * CH * 4; i += 4) {
    comp.data[i] = 0x6f;
    comp.data[i + 1] = 0x9a;
    comp.data[i + 2] = 0x4a;
    comp.data[i + 3] = 255;
  }
  const putPx = (x: number, y: number, r: number, g: number, b: number) => {
    if (x < 0 || y < 0 || x >= CW || y >= CH) return;
    const i = (y * CW + x) * 4;
    comp.data[i] = r;
    comp.data[i + 1] = g;
    comp.data[i + 2] = b;
    comp.data[i + 3] = 255;
  };
  const putBlock = (x: number, y: number, s: number, r: number, g: number, b: number) => {
    for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < s; xx++) putPx(x + xx, y + yy, r, g, b);
  };
  // Grass speckles per cell, 1 virtual px = 4 display px, deterministic.
  const speckle = (ox: number, oy: number, seed: number) => {
    const r = rng(seed);
    for (let k = 0; k < 46; k++) {
      const vx = Math.floor(r() * 20);
      const vy = Math.floor(r() * 26);
      const dark = r() < 0.6;
      putBlock(ox + vx * 4, oy + vy * 4, 4, dark ? 0x5d : 0x7f, dark ? 0x8a : 0xae, dark ? 0x3c : 0x56);
    }
  };
  const drawVirtual = (buf: Uint32Array, ox: number, oy: number, scale: number) => {
    for (let vy = 0; vy < 26; vy++)
      for (let vx = 0; vx < 20; vx++) {
        const v = buf[vy * 2 * 40 + vx * 2];
        if (!v) continue;
        putBlock(ox + vx * scale, oy + vy * scale, scale, v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff);
      }
  };
  for (let row = 0; row < 2; row++)
    for (let f = 0; f < 8; f++) {
      const ox = 8 + f * 88;
      const oy = 8 + row * 112;
      speckle(ox, oy, row * 8 + f + 1);
      drawVirtual(finishedFrame('VANGUARD', row, f), ox, oy, 4);
    }
  // Hero frames at 8x: idle f0, walk f2, shoot f5.
  const heroes: [number, number][] = [[1, 0], [0, 2], [1, 5]];
  heroes.forEach(([row, f], k) => {
    const ox = 8 + k * 176;
    const oy = 240;
    speckle(ox, oy, 100 + k);
    drawVirtual(finishedFrame('VANGUARD', row, f), ox, oy, 8);
  });
}
writeFileSync(COMP_OUT, PNG.sync.write(comp));
console.log('png: ' + COMP_OUT + ' ' + CW + 'x' + CH + ' (game-scale composite on grass)');
for (const id of OPS)
  console.log(id + ': 16 frames, colours/frame min ' + Math.min(...colorCounts[id]) + ' max ' + Math.max(...colorCounts[id]));
console.log('check_folk_pixelmap: PASS');
