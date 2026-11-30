// Self-check for the hand-placed player pixel maps (Stardew pilot, player redo 3).
// Run: npm run check. Validates the 16x32 design maps, the 2x-upscaled 32x64
// composed frames (palette, 2x2-block invariant, eyes/hands/portrait crop, the
// 1-design-px in-map outline) and exports the finished VANGUARD sheet + a
// game-scale composite on grass. The composite reproduces the live pipeline:
// NO finish() on the folk sheet (the outline is baked into the map — finish()'s
// 1-sheet-px ring is half-dropped by the live 2:1 downsample), then a 2:1 nearest
// downsample to virtual pixels, then 4x nearest upscale, on textured grass.
// If it looks wrong here, it looks wrong live.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { FOLK, FOLK_PAL, FOLK_TEMPLATE, folkFrameMap, folkPose } from '../src/folk_pixelmap.ts';
import type { OperatorId } from '../src/types.ts';

const OPS = Object.keys(FOLK) as OperatorId[];
const PAL_CHARS = 'SsALKPEH';

/** Pack '#rrggbb' the way sprite_kit.val does (ABGR in a Uint32). */
function val(hex: string): number {
  const n = parseInt(hex.slice(1, 7), 16);
  return ((0xff << 24) | ((n & 0xff) << 16) | (n & 0xff00) | ((n >> 16) & 0xff)) >>> 0;
}

/** 32x64 frame buffer for an operator/pose, exactly as makeSheet builds it
 *  (drawFolkMap only — no finish() on the folk sheet). */
function frameBuf(id: OperatorId, row: number, f: number): Uint32Array {
  const pal = FOLK_PAL[id];
  const map = folkFrameMap(FOLK[id], folkPose(f, row));
  const buf = new Uint32Array(32 * 64);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 32; x++) {
      const ch = map[y][x];
      if (ch !== '.') buf[y * 32 + x] = val(pal[ch]);
    }
  return buf;
}

// Template shape: 32 rows x 16 chars, only palette chars.
assert.equal(FOLK_TEMPLATE.length, 32, 'template: 32 rows');
for (let y = 0; y < 32; y++) {
  assert.equal(FOLK_TEMPLATE[y].length, 16, 'template row ' + y + ': 16 chars');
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
      assert.equal(map.length, 64, tag + ': 64 rows');
      const used = new Set<string>();
      for (let y = 0; y < 64; y++) {
        assert.equal(map[y].length, 32, tag + ' row ' + y + ': 32 chars');
        for (let x = 0; x < 32; x++) {
          const ch = map[y][x];
          assert.ok(ch === '.' || ch in pal, tag + ': char ' + ch + ' in palette');
          if (ch !== '.') used.add(pal[ch]);
        }
      }
      assert.ok(used.size <= 8, tag + ': <= 8 colours, got ' + used.size);
      colorCounts[id].push(used.size);
      // 2x2-block invariant: every design pixel survived the upscale whole,
      // so the live 2:1 downsample cannot drop half a feature by phase.
      for (let dy = 0; dy < 32; dy++)
        for (let dx = 0; dx < 16; dx++) {
          const c = map[dy * 2][dx * 2];
          assert.equal(map[dy * 2][dx * 2 + 1], c, tag + ': block (' + dx + ',' + dy + ') top row');
          assert.equal(map[dy * 2 + 1][dx * 2], c, tag + ': block (' + dx + ',' + dy + ') left col');
          assert.equal(map[dy * 2 + 1][dx * 2 + 1], c, tag + ': block (' + dx + ',' + dy + ') bottom-right');
        }
      // Boots end the frame: soles ('E') on rows 62-63, nothing below them.
      assert.ok(/[E]/.test(map[62]) || /[E]/.test(map[63]), tag + ': boot soles present');
      // Eyes: two 1-design-px dark dots ('E') at design (6,6) and (9,6) ->
      // 2 wide x 2 tall sheet blocks at (12-13,12-13) and (18-19,12-13),
      // shifted by lean (x2 sheet) / bob (x2 sheet). Skin ('S') must sit on
      // both sides of each eye (design x5/x7-8/x10-11). Blink puts the lid
      // ('S') on the eye rows and the lash ('s') on the row below; hurt
      // squeezes both rows shut ('s').
      const lean = (pose.lean ?? 0) * 2;
      const bob = pose.bob * 2;
      const eyeY = 12 + bob;
      for (const ex of [12 + lean, 18 + lean]) {
        for (let dx = 0; dx < 2; dx++) {
          const lid = pose.blink ? 'S' : pose.hurt ? 's' : 'E';
          assert.equal(map[eyeY][ex + dx], lid, tag + ': eye top at (' + (ex + dx) + ',' + eyeY + ')');
          assert.equal(map[eyeY + 1][ex + dx], lid, tag + ': eye bottom at (' + (ex + dx) + ',' + (eyeY + 1) + ')');
          if (pose.blink || pose.hurt) {
            assert.equal(map[eyeY + 2][ex + dx], 's', tag + ': eye lash at (' + (ex + dx) + ',' + (eyeY + 2) + ')');
            assert.equal(map[eyeY + 3][ex + dx], 's', tag + ': eye lash at (' + (ex + dx) + ',' + (eyeY + 3) + ')');
          }
        }
      }
      if (!pose.blink && !pose.hurt) {
        // Skin around the eyes: design (5,6),(7,6),(8,6),(10,6) — (11,6) is
        // the hood edge for PHANTOM, so it is not asserted here.
        for (const sx of [10 + lean, 14 + lean, 16 + lean, 20 + lean]) {
          assert.equal(map[eyeY][sx], 'S', tag + ': skin beside eye at (' + sx + ',' + eyeY + ')');
        }
      }
      if (pose.hurt) {
        assert.equal(map[16 + bob][8 + lean], 'E', tag + ': hurt bruise left');
        assert.equal(map[16 + bob][22 + lean], 'E', tag + ': hurt bruise right');
      }
      // Front hand holds the gun mount: skin at design (12-13,13) -> sheet
      // (24-27,26-27), shifted by lean/bob.
      if (!pose.dash) {
        assert.equal(map[26 + bob][24 + lean], 'S', tag + ': front hand skin at (24,26)');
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
          for (let x = Math.max(0, 4 + lean + pose.swing * 2); x <= 7 + lean + pose.swing * 2; x++)
            if (map[y] && map[y][x] === 'S') backHand = true;
        assert.ok(backHand, tag + ': back hand skin');
      }
      // Portrait crop: idle frame 0 (row 1, f 0) head/shoulders inside x 0..32, y 0..32.
      if (row === 1 && f === 0) {
        let minX = 32;
        let maxX = -1;
        let minY = 64;
        for (let y = 0; y < 32; y++)
          for (let x = 0; x < 32; x++) {
            if (map[y][x] !== '.') {
              minX = Math.min(minX, x);
              maxX = Math.max(maxX, x);
              minY = Math.min(minY, y);
            }
          }
        assert.ok(minX >= 0, tag + ': portrait minX ' + minX);
        assert.ok(maxX <= 31, tag + ': portrait maxX ' + maxX);
        assert.ok(minY <= 4, tag + ': portrait head top y ' + minY);
        assert.ok(maxX - minX >= 14, tag + ': portrait width ' + (maxX - minX));
        // In-map outline: 1 design px of 'E' left of the hair (design (2,2)
        // -> sheet (4-5,4-5)), left of the torso (design (4,11) -> sheet
        // (8-9,22-23); the legs shift with the stride so they cannot anchor
        // an outline assert) and right of the scarf tail (design (15,12) ->
        // sheet (30-31,24-25)).
        assert.equal(map[4][4], 'E', tag + ': outline left of hair');
        assert.equal(map[22][8], 'E', tag + ': outline left of torso');
        assert.equal(map[24][30], 'E', tag + ': outline right of tail');
        assert.equal(map[25][31], 'E', tag + ': outline right of tail, lower row');
        console.log(tag + ': portrait x ' + minX + '..' + maxX + ', head top y ' + minY);
      }
    }
  }
}

// PNG export: VANGUARD 16 frames as one 256x128 sheet (same layout as the game sheet).
const OUT = '/tmp/folk-player-vanguard.png';
const png = new PNG({ width: 256, height: 128 });
{
  for (let row = 0; row < 2; row++) {
    for (let f = 0; f < 8; f++) {
      const buf = frameBuf('VANGUARD', row, f);
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 32; x++) {
          const v = buf[y * 32 + x];
          if (!v) continue;
          const px = f * 32 + x;
          const py = row * 64 + y;
          const i = (py * 256 + px) * 4;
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
console.log('png: ' + OUT + ' 256x128 (sheet, no finish)');

// Game-scale composite: every frame downsampled 2:1 to virtual pixels (the
// live pipeline) then 4x nearest on textured grass, plus three 8x hero frames.
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const COMP_OUT = '/tmp/folk-player-vanguard-composite.png';
const CW = 584;
const CH = 552;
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
      const vx = Math.floor(r() * 16);
      const vy = Math.floor(r() * 32);
      const dark = r() < 0.6;
      putBlock(ox + vx * 4, oy + vy * 4, 4, dark ? 0x5d : 0x7f, dark ? 0x8a : 0xae, dark ? 0x3c : 0x56);
    }
  };
  const drawVirtual = (buf: Uint32Array, ox: number, oy: number, scale: number) => {
    for (let vy = 0; vy < 32; vy++)
      for (let vx = 0; vx < 16; vx++) {
        const v = buf[vy * 2 * 32 + vx * 2];
        if (!v) continue;
        putBlock(ox + vx * scale, oy + vy * scale, scale, v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff);
      }
  };
  for (let row = 0; row < 2; row++)
    for (let f = 0; f < 8; f++) {
      const ox = 8 + f * 72;
      const oy = 8 + row * 136;
      speckle(ox, oy, row * 8 + f + 1);
      drawVirtual(frameBuf('VANGUARD', row, f), ox, oy, 4);
    }
  // Hero frames at 8x: idle f0, walk f2, shoot f5.
  const heroes: [number, number][] = [[1, 0], [0, 2], [1, 5]];
  heroes.forEach(([row, f], k) => {
    const ox = 8 + k * 144;
    const oy = 288;
    speckle(ox, oy, 100 + k);
    drawVirtual(frameBuf('VANGUARD', row, f), ox, oy, 8);
  });
}
writeFileSync(COMP_OUT, PNG.sync.write(comp));
console.log('png: ' + COMP_OUT + ' ' + CW + 'x' + CH + ' (game-scale composite on grass)');
for (const id of OPS)
  console.log(id + ': 16 frames, colours/frame min ' + Math.min(...colorCounts[id]) + ' max ' + Math.max(...colorCounts[id]));
console.log('check_folk_pixelmap: PASS');
