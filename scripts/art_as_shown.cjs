// Preview a sprite sheet frame the way the game will actually show it, and test whether the
// art survives. The game draws the scene on a 360x270 canvas where 1 virtual px = 2 world units,
// so a sprite drawn at W world units covers W/2 virtual px.
//
//   node scripts/art_as_shown.cjs <sheet.png> <frameW> <frameH> <drawnWorldW> [col] [row] [zoom] [out.png]
//
//   drawnWorldW = how wide the game draws one frame, in world units (find it at the draw call).
//   ratio = (drawnWorldW / 2) / frameW   1 = 1:1 (fine), 0.5 = shrunk 2:1 (loses 3 of 4 px)
//
// Output: out.png with the authored frame on the left and "as shown" on the right, same size.
// Verdict: PASS when ratio is 1, or ratio is 0.5 and every aligned 2x2 block is one colour
// (art authored at the shown size and stored as 2x2 blocks, so the shrink is lossless).
const fs = require('fs');
const path = require('path');
const { PNG } = require(path.join(__dirname, '..', 'node_modules', 'pngjs'));

const [sheetPath, fw, fh, dw, colArg, rowArg, zoomArg, outArg] = process.argv.slice(2);
if (!sheetPath || !fw || !fh || !dw) {
  console.log('usage: node scripts/art_as_shown.cjs <sheet.png> <frameW> <frameH> <drawnWorldW> [col] [row] [zoom] [out.png]');
  process.exit(2);
}
const FW = +fw, FH = +fh, DW = +dw, COL = +(colArg ?? 0), ROW = +(rowArg ?? 0), Z = +(zoomArg ?? 8);
const out = outArg || path.join(path.dirname(sheetPath), 'as_shown_preview.png');
const src = PNG.sync.read(fs.readFileSync(sheetPath));
const UPP = +(process.env.UPP || 1); // world units per scene pixel: 1 since SCENE_MUL=2 (was 2)
const ratio = DW / UPP / FW;
const px = (x, y) => {
  const i = ((ROW * FH + y) * src.width + COL * FW + x) * 4;
  return [src.data[i], src.data[i + 1], src.data[i + 2], src.data[i + 3]];
};

// what the canvas keeps: nearest neighbour picks one source pixel per shown pixel
const SW = Math.max(1, Math.round(FW * ratio)), SH = Math.max(1, Math.round(FH * ratio));
const shown = [];
for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
  const sx = Math.min(FW - 1, Math.floor((x + 0.5) / ratio)), sy = Math.min(FH - 1, Math.floor((y + 0.5) / ratio));
  shown.push(px(sx, sy));
}

// 2x2 block uniformity: share of aligned blocks that hold more than one colour
let blocks = 0, mixed = 0, opaque = 0;
for (let y = 0; y + 1 < FH; y += 2) for (let x = 0; x + 1 < FW; x += 2) {
  const c = [px(x, y), px(x + 1, y), px(x, y + 1), px(x + 1, y + 1)].map((p) => p.join(','));
  if (c.every((v) => v.endsWith(',0'))) continue;
  blocks++;
  if (new Set(c).size > 1) mixed++;
}
for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (px(x, y)[3] > 0) opaque++;

const W = FW * Z, H = FH * Z;
const png = new PNG({ width: W * 2 + 10, height: H });
for (let i = 0; i < png.data.length; i += 4) { png.data[i] = 70; png.data[i + 1] = 96; png.data[i + 2] = 58; png.data[i + 3] = 255; }
const paint = (ox, getter, w, h, scale) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = getter(x, y);
    if (p[3] < 10) continue;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const ox2 = ox + x * scale + dx, oy = y * scale + dy;
      if (ox2 >= png.width || oy >= png.height) continue;
      const i = (oy * png.width + ox2) * 4;
      png.data[i] = p[0]; png.data[i + 1] = p[1]; png.data[i + 2] = p[2]; png.data[i + 3] = 255;
    }
  }
};
paint(0, px, FW, FH, Z);
paint(W + 10, (x, y) => shown[y * SW + x], SW, SH, Math.round(Z / ratio));
fs.writeFileSync(out, PNG.sync.write(png));

const mixedPct = blocks ? Math.round((mixed / blocks) * 100) : 0;
let verdict;
if (Math.abs(ratio - 1) < 1e-6) verdict = 'PASS  (drawn 1:1, nothing is lost)';
else if (Math.abs(ratio - 0.5) < 1e-6) verdict = mixedPct === 0
  ? 'PASS  (shrunk 2:1 but every 2x2 block is one colour: lossless)'
  : `FAIL  (shrunk 2:1 and ${mixedPct}% of 2x2 blocks hold detail that will be thrown away)`;
else verdict = `FAIL  (ratio ${ratio}: not 1 or 0.5, the pixels will be uneven)`;
console.log(`frame ${FW}x${FH}, drawn ${DW} world units wide = ${SW}x${SH} virtual px, ratio ${ratio}`);
console.log(`opaque px ${opaque}, aligned 2x2 blocks ${blocks}, mixed ${mixed} (${mixedPct}%)`);
console.log(verdict);
console.log('preview ->', out);
process.exit(verdict.startsWith('PASS') ? 0 : 1);
