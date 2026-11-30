// Self-check for the hand-placed player pixel maps (Stardew pilot, step 1).
// Run: npm run check. Validates every composed frame (52x40, palette, eye/hand,
// portrait crop) and exports the VANGUARD 16-frame sheet to /tmp as PNG.
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { FOLK, FOLK_PAL, FOLK_TEMPLATE, folkFrameMap, folkPose } from '../src/folk_pixelmap.ts';
import type { OperatorId } from '../src/types.ts';

const OPS = Object.keys(FOLK) as OperatorId[];
const PAL_CHARS = 'SsALKPEHY';

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

// Template shape: 52 rows x 40 chars, only palette chars.
assert.equal(FOLK_TEMPLATE.length, 52, 'template: 52 rows');
for (let y = 0; y < 52; y++) {
  assert.equal(FOLK_TEMPLATE[y].length, 40, 'template row ' + y + ': 40 chars');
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
      // Nothing below the foot row: the frame keeps 6px clear under the feet.
      for (let y = 48; y < 52; y++) assert.ok(!/[^.]/.test(map[y]), tag + ': rows 48-51 empty');
      // Feet present on/under row 47 (a lifted foot sits higher).
      assert.ok(/[S]/.test(map[46]) || /[S]/.test(map[47]) || /[S]/.test(map[45]), tag + ': feet present');
      // Eye: 2x2 at the front of the face (x22-23, y13-14), shifted by lean/bob.
      const lean = pose.lean ?? 0;
      const ex = 22 + lean;
      const ey = 13 + pose.bob;
      if (pose.blink) {
        assert.equal(map[ey][ex], 'S', tag + ': blink lid');
        assert.equal(map[ey + 1][ex], 's', tag + ': blink lash');
      } else if (pose.hurt) {
        assert.equal(map[ey][ex], 's', tag + ': hurt eye shut');
        assert.equal(map[ey + 2][ex - 1], 'E', tag + ': hurt bruise');
      } else {
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const)
          assert.equal(map[ey + dy][ex + dx], 'Y', tag + ': eye at (' + (ex + dx) + ',' + (ey + dy) + ')');
      }
      // Front hand holds the gun mount: skin at (CX+11, 26) = (29, 26), shifted by lean/bob.
      if (!pose.dash) {
        assert.equal(map[26 + pose.bob][29 + lean], 'S', tag + ': front hand skin at (29,26)');
      } else {
        // Dash tucks the arm across the chest: the hand is skin somewhere on rows 27-30.
        let found = false;
        for (let y = 27; y <= 30; y++)
          for (let x = 18; x <= 26; x++) if (map[y + pose.bob] && map[y + pose.bob][x] === 'S') found = true;
        assert.ok(found, tag + ': dash hand skin');
      }
      // Back hand: a skin fist at (9..11, 29..30), shifted by lean+swing/bob.
      // At full forward swing (swing >= 3) its left edge reaches the torso edge and
      // the far arm passes behind the body, as in the old sprite - then it is hidden.
      // (Lean shifts arm and torso together, so only the swing matters here.)
      if (pose.swing < 3) {
        let backHand = false;
        for (let y = 29 + pose.bob; y <= 30 + pose.bob; y++)
          for (let x = 9 + lean + pose.swing; x <= 11 + lean + pose.swing; x++)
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

// PNG export: VANGUARD 16 frames as one 320x104 sheet (same layout as the game sheet).
const OUT = '/tmp/folk-player-vanguard.png';
const png = new PNG({ width: 320, height: 104 });
{
  const pal = FOLK_PAL.VANGUARD;
  for (let row = 0; row < 2; row++) {
    for (let f = 0; f < 8; f++) {
      const map = folkFrameMap(FOLK.VANGUARD, folkPose(f, row));
      for (let y = 0; y < 52; y++) {
        for (let x = 0; x < 40; x++) {
          const ch = map[y][x];
          if (ch === '.') continue;
          const [r, g, b] = hexToRgb(pal[ch]);
          const px = f * 40 + x;
          const py = row * 52 + y;
          const i = (py * 320 + px) * 4;
          png.data[i] = r;
          png.data[i + 1] = g;
          png.data[i + 2] = b;
          png.data[i + 3] = 255;
        }
      }
    }
  }
}
writeFileSync(OUT, PNG.sync.write(png));
{
  const back = PNG.sync.read(readFileSync(OUT));
  assert.equal(back.width, 320, 'png width');
  assert.equal(back.height, 104, 'png height');
  const colours = new Set<string>();
  for (let i = 0; i < back.data.length; i += 4) {
    if (back.data[i + 3] === 0) continue;
    colours.add(back.data[i] + ',' + back.data[i + 1] + ',' + back.data[i + 2]);
  }
  assert.ok(colours.size <= 8, 'png colours <= 8, got ' + colours.size);
  console.log('png: ' + OUT + ' 320x104, ' + colours.size + ' colours');
}
for (const id of OPS)
  console.log(id + ': 16 frames, colours/frame min ' + Math.min(...colorCounts[id]) + ' max ' + Math.max(...colorCounts[id]));
console.log('check_folk_pixelmap: PASS');
