// Build the in-game player walk sheet from the approved up-fixed sheet
// (down-walk marching step + up-walk one-high-one-low steps, all four walk
// frames narrow and consistent with the standing frames).
// Input:  ~/workspace/pilot-previews/player-walk-sheet-upfixed4.png
//         1560x2360, white background, 4x4 grid, cells 360x560, gap 24, offset 24.
//         Rows: 0=down, 1=left, 2=up, 3=right. Cols: 0=stand, 1=walk A, 2=stand, 3=walk B.
// Output: public/assets/pixel/player_walk.png — 160x256, 16 frames of 40x64,
//         transparent background, uniform grid (frame = row*4+col).
//         The figure is downscaled with an area-weighted box filter; the white
//         background is removed by flood-fill from the sheet border, so white
//         scarf checkers / eye whites inside the figure stay opaque.
//         Frames are 40x63 of figure placed at the top of a 40x64 cell, so the
//         feet land on row 62 (FOLK_FOOT), matching the old folk sheet.
// Preview: ~/workspace/pilot-previews/player-walk-game-preview.png — the 16
//         frames at 4x nearest-neighbour on grass (what the player sees on a
//         1080p screen), with a red cross marking the gun-mount point on the
//         standing frames (mount = centre +-10 world, 34 world above the feet).
// Run: node scripts/build_player_walk_sheet.cjs
const { PNG } = require('pngjs');
const fs = require('fs');
const path = require('path');

const SRC = '/home/hatch/workspace/pilot-previews/player-walk-sheet-upfixed4.png';
const OUT = path.join(__dirname, '..', 'public', 'assets', 'pixel', 'player_walk.png');
const PREVIEW = '/home/hatch/workspace/pilot-previews/player-walk-game-preview.png';

const CELL_W = 360, CELL_H = 560, GAP = 24, OFF = 24;
const FW = 40, FH = 64, FIG_H = 63; // frame 40x64, figure 40x63 (feet on row 62)
const COLS = 4, ROWS = 4;

const src = PNG.sync.read(fs.readFileSync(SRC));
console.log('source', src.width + 'x' + src.height);
const corner = (x, y) => { const i = (y * src.width + x) * 4; return [src.data[i], src.data[i + 1], src.data[i + 2], src.data[i + 3]]; };
console.log('corner px', JSON.stringify(corner(0, 0)), 'centre-gap px', JSON.stringify(corner(400, 600)));

// ---- background mask by flood fill from the border through near-white ----
const W = src.width, H = src.height;
const nearWhite = (x, y) => { const i = (y * W + x) * 4; return src.data[i] > 245 && src.data[i + 1] > 245 && src.data[i + 2] > 245; };
const bg = new Uint8Array(W * H); // 1 = background (transparent)
const queue = new Int32Array(W * H);
let qh = 0, qt = 0;
const seed = (x, y) => { const id = y * W + x; if (!bg[id] && nearWhite(x, y)) { bg[id] = 1; queue[qt++] = id; } };
for (let x = 0; x < W; x++) { seed(x, 0); seed(x, H - 1); }
for (let y = 0; y < H; y++) { seed(0, y); seed(W - 1, y); }
while (qh < qt) {
  const id = queue[qh++];
  const x = id % W, y = (id / W) | 0;
  if (x > 0) seed(x - 1, y);
  if (x < W - 1) seed(x + 1, y);
  if (y > 0) seed(x, y - 1);
  if (y < H - 1) seed(x, y + 1);
}
let bgCount = 0; for (let i = 0; i < W * H; i++) bgCount += bg[i];
console.log('background pixels', bgCount, '/', W * H);

// ---- area-weighted box downscale of one cell to FW x FIG_H ----
function downscaleCell(cx0, cy0) {
  const out = new PNG({ width: FW, height: FIG_H });
  const sx = CELL_W / FW, sy = CELL_H / FIG_H;
  for (let oy = 0; oy < FIG_H; oy++) {
    for (let ox = 0; ox < FW; ox++) {
      const x0 = cx0 + ox * sx, x1 = x0 + sx;
      const y0 = cy0 + oy * sy, y1 = y0 + sy;
      let r = 0, g = 0, b = 0, aW = 0;
      const ix0 = Math.max(cx0, Math.floor(x0)), ix1 = Math.min(cx0 + CELL_W, Math.ceil(x1));
      const iy0 = Math.max(cy0, Math.floor(y0)), iy1 = Math.min(cy0 + CELL_H, Math.ceil(y1));
      for (let syi = iy0; syi < iy1; syi++) {
        const wy = Math.min(y1, syi + 1) - Math.max(y0, syi);
        if (wy <= 0) continue;
        for (let sxi = ix0; sxi < ix1; sxi++) {
          const wx = Math.min(x1, sxi + 1) - Math.max(x0, sxi);
          if (wx <= 0) continue;
          const id = syi * W + sxi;
          if (bg[id]) continue; // transparent background
          const w = wx * wy;
          const i = id * 4;
          r += src.data[i] * w; g += src.data[i + 1] * w; b += src.data[i + 2] * w;
          aW += w;
        }
      }
      const di = (oy * FW + ox) * 4;
      const area = sx * sy;
      if (aW <= 0) { out.data[di + 3] = 0; out.data[di] = 0; out.data[di + 1] = 0; out.data[di + 2] = 0; }
      else {
        out.data[di] = Math.round(r / aW);
        out.data[di + 1] = Math.round(g / aW);
        out.data[di + 2] = Math.round(b / aW);
        out.data[di + 3] = Math.round((aW / area) * 255);
      }
    }
  }
  return out;
}

const sheet = new PNG({ width: FW * COLS, height: FH * ROWS });
for (let i = 0; i < sheet.width * sheet.height; i++) sheet.data[i * 4 + 3] = 0;
const frames = [];
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const cell = downscaleCell(OFF + c * (CELL_W + GAP), OFF + r * (CELL_H + GAP));
    frames.push({ r, c, cell });
    // blit into the sheet at (c*FW, r*FH), figure rows 0..62, row 63 transparent
    for (let y = 0; y < FIG_H; y++) for (let x = 0; x < FW; x++) {
      const si = (y * FW + x) * 4;
      const di = ((r * FH + y) * sheet.width + c * FW + x) * 4;
      sheet.data[di] = cell.data[si]; sheet.data[di + 1] = cell.data[si + 1];
      sheet.data[di + 2] = cell.data[si + 2]; sheet.data[di + 3] = cell.data[si + 3];
    }
    // measure the tight bbox of the downscaled frame (alpha > 0)
    let bx0 = FW, bx1 = -1, by0 = FIG_H, by1 = -1, opaque = 0;
    for (let y = 0; y < FIG_H; y++) for (let x = 0; x < FW; x++) {
      if (cell.data[(y * FW + x) * 4 + 3] > 0) {
        opaque++;
        if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
      }
    }
    console.log(`frame r${r}c${c} (${['down', 'left', 'up', 'right'][r]} ${['stand', 'walkA', 'stand', 'walkB'][c]}): bbox x${bx0}-${bx1} y${by0}-${by1} = ${bx1 - bx0 + 1}x${by1 - by0 + 1}, opaque ${opaque}px`);
  }
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, PNG.sync.write(sheet));
console.log('wrote', OUT, sheet.width + 'x' + sheet.height);

// ---- preview: 16 frames at 4x nearest-neighbour on grass, with gun-mount crosses ----
// Mount: centre +-10 world, 34 world above the feet. In frame coords (40x64,
// feet on row 62): mount = (20 +- 10, 62 - 34) = (10 | 30, 28). Drawn on the
// standing frames (cols 0 and 2) as a red cross.
const SCALE = 4;
const PW = COLS * FW * SCALE + (COLS + 1) * 16;
const PH = ROWS * FH * SCALE + (ROWS + 1) * 16;
const prev = new PNG({ width: PW, height: PH });
const GRASS = [0x6f, 0x9a, 0x4a];
for (let i = 0; i < PW * PH; i++) { prev.data[i * 4] = GRASS[0]; prev.data[i * 4 + 1] = GRASS[1]; prev.data[i * 4 + 2] = GRASS[2]; prev.data[i * 4 + 3] = 255; }
const putPx = (x, y, r, g, b, a = 255) => {
  if (x < 0 || y < 0 || x >= PW || y >= PH) return;
  const i = (y * PW + x) * 4;
  if (a >= 255) { prev.data[i] = r; prev.data[i + 1] = g; prev.data[i + 2] = b; prev.data[i + 3] = 255; }
  else { prev.data[i] = Math.round(prev.data[i] * (1 - a / 255) + r * (a / 255)); prev.data[i + 1] = Math.round(prev.data[i + 1] * (1 - a / 255) + g * (a / 255)); prev.data[i + 2] = Math.round(prev.data[i + 2] * (1 - a / 255) + b * (a / 255)); }
};
frames.forEach(({ r, c, cell }) => {
  const ox = 16 + c * (FW * SCALE + 16);
  const oy = 16 + r * (FH * SCALE + 16);
  for (let y = 0; y < FIG_H; y++) for (let x = 0; x < FW; x++) {
    const si = (y * FW + x) * 4;
    const a = cell.data[si + 3];
    if (a <= 0) continue;
    for (let dy = 0; dy < SCALE; dy++) for (let dx = 0; dx < SCALE; dx++)
      putPx(ox + x * SCALE + dx, oy + y * SCALE + dy, cell.data[si], cell.data[si + 1], cell.data[si + 2], a);
  }
  // ground line under the feet (feet on row 62 -> y = oy + 62*SCALE)
  const gy = oy + 62 * SCALE;
  for (let x = ox - 8; x < ox + FW * SCALE + 8; x++) { putPx(x, gy, 0x2a, 0x1e, 0x12); putPx(x, gy + 1, 0x2a, 0x1e, 0x12); }
  // gun-mount cross on standing frames: frame coords (10,28) and (30,28)
  if (c === 0 || c === 2) {
    for (const mx of [10, 30]) {
      const cxp = ox + mx * SCALE, cyp = oy + 28 * SCALE;
      for (let k = -6; k <= 6; k++) { putPx(cxp + k, cyp, 255, 0, 0); putPx(cxp, cyp + k, 255, 0, 0); }
    }
  }
});
fs.writeFileSync(PREVIEW, PNG.sync.write(prev));
console.log('wrote', PREVIEW, PW + 'x' + PH);
