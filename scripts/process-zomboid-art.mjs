// GĐ44 — Process real hand-painted Project Zomboid art (material textures +
// chroma-keyed isometric trees, furniture & street props) into crisp game-ready PNGs.
// Run: node scripts/process-zomboid-art.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';

const RAW_DIR = 'C:/Users/dat/.gemini/antigravity/brain/2ae392dc-13e4-4927-a2fe-32b88385dfa2/scratch/art_raw';
mkdirSync('public/assets/textures', { recursive: true });
mkdirSync('public/assets/sprites', { recursive: true });

function readPng(p) {
  return PNG.sync.read(readFileSync(p));
}

function areaDownsample(src, dstW, dstH) {
  const dst = new PNG({ width: dstW, height: dstH });
  const sx = src.width / dstW;
  const sy = src.height / dstH;
  for (let y = 0; y < dstH; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < dstW; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let r = 0, g = 0, b = 0, a = 0, cnt = 0;
      for (let py = y0; py < y1 && py < src.height; py++) {
        for (let px = x0; px < x1 && px < src.width; px++) {
          const i = (py * src.width + px) * 4;
          const pa = src.data[i + 3];
          r += src.data[i] * pa;
          g += src.data[i + 1] * pa;
          b += src.data[i + 2] * pa;
          a += pa;
          cnt++;
        }
      }
      const di = (y * dstW + x) * 4;
      if (a > 0) {
        dst.data[di] = Math.round(r / a);
        dst.data[di + 1] = Math.round(g / a);
        dst.data[di + 2] = Math.round(b / a);
        dst.data[di + 3] = Math.round(a / cnt);
      } else {
        dst.data[di] = dst.data[di + 1] = dst.data[di + 2] = dst.data[di + 3] = 0;
      }
    }
  }
  return dst;
}

// --- 1. Downsample 5 real painted seamless material textures to 256x256 ------
// fix-nograss: grass removed from the pipeline (tex-grass.png deleted).
const TEX_FILES = [
  ['asphalt', 'tex-asphalt.png'],
  ['sidewalk', 'tex-sidewalk.png'],
  ['roof_tile', 'tex-roof-tile.png'],
  ['roof_concrete', 'tex-roof-concrete.png'],
  ['wall_plaster', 'tex-wall-plaster.png'],
];

for (const [rawName, outName] of TEX_FILES) {
  const src = readPng(join(RAW_DIR, `${rawName}.png`));
  const dst = areaDownsample(src, 256, 256);
  writeFileSync(`public/assets/textures/${outName}`, PNG.sync.write(dst));
  console.log(`WROTE public/assets/textures/${outName} (256x256)`);
}

// --- 2. Generate seamless painterly water & Hanoi 1993 gạch bông floor ------
function hash2(x, y, seed) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function tileNoise(x, y, period, seed) {
  const gx = ((x % period) + period) % period;
  const gy = ((y % period) + period) % period;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const fx = gx - x0;
  const fy = gy - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const v00 = hash2(x0, y0, seed);
  const v10 = hash2(x1, y0, seed);
  const v01 = hash2(x0, y1, seed);
  const v11 = hash2(x1, y1, seed);
  return (v00 * (1 - ux) + v10 * ux) * (1 - uy) + (v01 * (1 - ux) + v11 * ux) * uy;
}

{
  // Painterly murky slate-teal Zomboid urban lake water (256x256 seamless)
  const wPng = new PNG({ width: 256, height: 256 });
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const n1 = tileNoise(x / 16, y / 32, 16, 11);
      const n2 = tileNoise(x / 8, y / 16, 32, 27);
      const n3 = tileNoise(x / 4, y / 4, 64, 53);
      const wave = Math.sin((x / 256) * Math.PI * 12 + n1 * 4.5) * 0.5 + 0.5;
      const v = n1 * 0.45 + n2 * 0.3 + n3 * 0.15 + wave * 0.1;
      const i = (y * 256 + x) * 4;
      wPng.data[i] = Math.round(30 + v * 28);
      wPng.data[i + 1] = Math.round(68 + v * 38);
      wPng.data[i + 2] = Math.round(80 + v * 36);
      wPng.data[i + 3] = 255;
    }
  }
  writeFileSync('public/assets/textures/tex-water.png', PNG.sync.write(wPng));
  console.log('WROTE public/assets/textures/tex-water.png (256x256)');

  // Painterly weathered Hanoi 1993 "gạch bông" patterned cement floor (256x256 seamless)
  const fPng = new PNG({ width: 256, height: 256 });
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const tx = Math.floor(x / 32);
      const ty = Math.floor(y / 32);
      const lx = x % 32;
      const ly = y % 32;
      const dx = Math.abs(lx - 15.5);
      const dy = Math.abs(ly - 15.5);
      const grit = (tileNoise(x / 6, y / 6, 42, 91) - 0.5) * 24;
      const grout = lx === 0 || ly === 0 || lx === 31 || ly === 31;
      let r = 166, g = 156, b = 132; // dusty cream
      if (grout) {
        r = 74; g = 70; b = 62;
      } else if ((tx + ty) % 2 === 0) {
        // Muted sage-olive tile with diamond cream medallion
        if (dx + dy < 9.5) { r = 172; g = 162; b = 138; }
        else if (dx + dy < 11.5) { r = 128; g = 104; b = 74; }
        else { r = 104; g = 118; b = 102; }
      } else {
        // Warm ochre-cream tile with corner motif
        if (dx + dy < 6.5) { r = 148; g = 114; b = 78; }
        else if (dx > 11 && dy > 11) { r = 98; g = 110; b = 96; }
        else { r = 176; g = 166; b = 142; }
      }
      const i = (y * 256 + x) * 4;
      fPng.data[i] = Math.max(0, Math.min(255, Math.round(r + grit)));
      fPng.data[i + 1] = Math.max(0, Math.min(255, Math.round(g + grit)));
      fPng.data[i + 2] = Math.max(0, Math.min(255, Math.round(b + grit)));
      fPng.data[i + 3] = 255;
    }
  }
  writeFileSync('public/assets/textures/tex-floor-bong.png', PNG.sync.write(fPng));
  console.log('WROTE public/assets/textures/tex-floor-bong.png (256x256)');
}

// --- 3. Smart Magenta Chroma-Key + Despill + Connected-Component Slicing -----
function isMagentaBg(r, g, b) {
  // Strong pink/magenta where both R and B are high and G is significantly lower
  const rbMin = Math.min(r, b);
  return rbMin > 135 && r > 150 && b > 140 && (rbMin - g) > 55;
}

function chromaKeyRegion(src, rx, ry, rw, rh) {
  const out = new PNG({ width: rw, height: rh });
  const visited = new Uint8Array(rw * rh);
  const bg = new Uint8Array(rw * rh);

  // Copy pixels first
  for (let y = 0; y < rh; y++) {
    for (let x = 0; x < rw; x++) {
      const si = ((ry + y) * src.width + (rx + x)) * 4;
      const di = (y * rw + x) * 4;
      out.data[di] = src.data[si];
      out.data[di + 1] = src.data[si + 1];
      out.data[di + 2] = src.data[si + 2];
      out.data[di + 3] = 255;
    }
  }

  // BFS flood-fill from all border pixels AND any strong interior magenta holes (e.g. between tree branches)
  const queue = [];
  const trySeed = (x, y) => {
    const idx = y * rw + x;
    if (visited[idx]) return;
    const di = idx * 4;
    if (isMagentaBg(out.data[di], out.data[di + 1], out.data[di + 2])) {
      visited[idx] = 1;
      bg[idx] = 1;
      queue.push(idx);
    }
  };
  for (let x = 0; x < rw; x++) { trySeed(x, 0); trySeed(x, rh - 1); }
  for (let y = 0; y < rh; y++) { trySeed(0, y); trySeed(rw - 1, y); }
  // Also catch isolated pure-magenta sky holes inside tree canopies / chair legs
  for (let y = 1; y < rh - 1; y++) {
    for (let x = 1; x < rw - 1; x++) {
      const idx = y * rw + x;
      if (visited[idx]) continue;
      const di = idx * 4;
      const r = out.data[di], g = out.data[di + 1], b = out.data[di + 2];
      if (r > 195 && b > 195 && g < 95) {
        visited[idx] = 1;
        bg[idx] = 1;
        queue.push(idx);
      }
    }
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const cx = cur % rw;
    const cy = (cur - cx) / rw;
    const neigh = [
      cx > 0 ? cur - 1 : -1,
      cx < rw - 1 ? cur + 1 : -1,
      cy > 0 ? cur - rw : -1,
      cy < rh - 1 ? cur + rw : -1,
    ];
    for (const ni of neigh) {
      if (ni < 0 || visited[ni]) continue;
      const di = ni * 4;
      const r = out.data[di], g = out.data[di + 1], b = out.data[di + 2];
      if (isMagentaBg(r, g, b) || (r > 130 && b > 125 && Math.min(r, b) - g > 38)) {
        visited[ni] = 1;
        bg[ni] = 1;
        queue.push(ni);
      }
    }
  }

  // Clear background pixels & aggressively despill 1-2px anti-aliased fringe
  for (let idx = 0; idx < rw * rh; idx++) {
    const di = idx * 4;
    if (bg[idx]) {
      out.data[di] = out.data[di + 1] = out.data[di + 2] = out.data[di + 3] = 0;
    } else {
      const x = idx % rw;
      const y = (idx - x) / rw;
      let nearBg = false;
      for (let dy = -1; dy <= 1 && !nearBg; dy++) {
        for (let dx = -1; dx <= 1 && !nearBg; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < rw && ny < rh && bg[ny * rw + nx]) nearBg = true;
        }
      }
      if (nearBg) {
        const r = out.data[di], g = out.data[di + 1], b = out.data[di + 2];
        const spill = Math.min(r, b) - g;
        if (spill > 20) {
          out.data[di] = Math.max(0, r - Math.round(spill * 0.75));
          out.data[di + 2] = Math.max(0, b - Math.round(spill * 0.75));
          if (spill > 50) out.data[di + 3] = 140;
        }
      }
    }
  }
  return out;
}

function findComponents(png, minArea = 500) {
  const w = png.width, h = png.height;
  const seen = new Uint8Array(w * h);
  const comps = [];
  const stack = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x;
      if (seen[start] || png.data[start * 4 + 3] < 40) continue;
      seen[start] = 1;
      stack.push(start);
      let minX = x, maxX = x, minY = y, maxY = y, area = 0;
      while (stack.length > 0) {
        const cur = stack.pop();
        const cx = cur % w;
        const cy = (cur - cx) / w;
        area++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        // 8-connected (radius 2 gap bridge so thin parts like antennas stay merged)
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const ni = ny * w + nx;
            if (!seen[ni] && png.data[ni * 4 + 3] >= 40) {
              seen[ni] = 1;
              stack.push(ni);
            }
          }
        }
      }
      if (area >= minArea) comps.push({ minX, minY, maxX, maxY, cx: (minX + maxX) * 0.5, cy: (minY + maxY) * 0.5, area });
    }
  }
  return comps;
}

function blitFit(src, box, dst, cellX, cellY, cellW, cellH, padPx = 3, alignBottom = true) {
  const bw = box.maxX - box.minX + 1;
  const bh = box.maxY - box.minY + 1;
  const availW = cellW - padPx * 2;
  const availH = cellH - padPx * 2;
  const scale = Math.min(availW / bw, availH / bh);
  const tw = Math.max(1, Math.round(bw * scale));
  const th = Math.max(1, Math.round(bh * scale));

  // Crop sub-image first
  const crop = new PNG({ width: bw, height: bh });
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const si = ((box.minY + y) * src.width + (box.minX + x)) * 4;
      const di = (y * bw + x) * 4;
      crop.data[di] = src.data[si];
      crop.data[di + 1] = src.data[si + 1];
      crop.data[di + 2] = src.data[si + 2];
      crop.data[di + 3] = src.data[si + 3];
    }
  }
  const scaled = areaDownsample(crop, tw, th);

  // Clear destination cell first
  for (let y = 0; y < cellH; y++) {
    for (let x = 0; x < cellW; x++) {
      const di = ((cellY + y) * dst.width + (cellX + x)) * 4;
      dst.data[di] = dst.data[di + 1] = dst.data[di + 2] = dst.data[di + 3] = 0;
    }
  }

  const offX = cellX + Math.floor((cellW - tw) / 2);
  const offY = alignBottom
    ? cellY + cellH - padPx - th
    : cellY + Math.floor((cellH - th) / 2);

  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const si = (y * tw + x) * 4;
      if (scaled.data[si + 3] < 20) continue;
      const di = ((offY + y) * dst.width + (offX + x)) * 4;
      dst.data[di] = scaled.data[si];
      dst.data[di + 1] = scaled.data[si + 1];
      dst.data[di + 2] = scaled.data[si + 2];
      dst.data[di + 3] = scaled.data[si + 3];
    }
  }
}

// --- 4. Upgrade public/assets/sprites/trees-iso.png (384x96, 4 Hanoi trees) --
{
  const raw = readPng(join(RAW_DIR, 'trees.png'));
  // Top half has all 4 distinct painted Hanoi trees neatly separated
  const topKeyed = chromaKeyRegion(raw, 0, 0, raw.width, Math.floor(raw.height * 0.5));
  const comps = findComponents(topKeyed, 2000).sort((a, b) => a.cx - b.cx);
  console.log('trees top-row components found:', comps.length);
  if (comps.length >= 4) {
    const out = new PNG({ width: 384, height: 96 });
    out.data.fill(0);
    for (let c = 0; c < 4; c++) {
      blitFit(topKeyed, comps[c], out, c * 96, 0, 96, 96, 4, true);
    }
    writeFileSync('public/assets/sprites/trees-iso.png', PNG.sync.write(out));
    console.log('UPGRADED public/assets/sprites/trees-iso.png with real painted Hanoi trees (384x96)');
  }
}

// --- 5. Upgrade public/assets/sprites/props-iso.png (512x64, cols 0,5,6,7) ---
{
  const raw = readPng(join(RAW_DIR, 'props.png'));
  const topKeyed = chromaKeyRegion(raw, 0, 0, raw.width, Math.floor(raw.height * 0.5));
  const comps = findComponents(topKeyed, 1500).sort((a, b) => a.cx - b.cx);
  console.log('props top-row components found:', comps.length);
  if (comps.length >= 4) {
    const out = readPng('public/assets/sprites/props-iso.png');
    // Col 0: trà đá stall, Col 5: Zomboid crate, Col 6: rain collector, Col 7: generator
    const destCols = [0, 5, 6, 7];
    for (let i = 0; i < 4; i++) {
      blitFit(topKeyed, comps[i], out, destCols[i] * 64, 0, 64, 64, 3, true);
    }
    writeFileSync('public/assets/sprites/props-iso.png', PNG.sync.write(out));
    console.log('UPGRADED public/assets/sprites/props-iso.png with real painted stall/crate/collector/generator (512x64)');
  }
}

// --- 6. Upgrade public/assets/sprites/furniture-iso.png (704x64, 8 painted) --
{
  const raw = readPng(join(RAW_DIR, 'furniture.png'));
  const keyed = chromaKeyRegion(raw, 0, 0, raw.width, raw.height);
  const comps = findComponents(keyed, 1800);
  const midY = raw.height * 0.5;
  const row1 = comps.filter((c) => c.cy < midY).sort((a, b) => a.cx - b.cx);
  const row2 = comps.filter((c) => c.cy >= midY).sort((a, b) => a.cx - b.cx);
  console.log('furniture components found: row1=', row1.length, 'row2=', row2.length);
  if (row1.length >= 4 && row2.length >= 4) {
    const out = readPng('public/assets/sprites/furniture-iso.png');
    // FURNITURE_FRAME_MAP: 0:bed, 1:table, 2:fridge, 3:cupboard, 4:wardrobe, 5:shelf, 6:counter, 7:desk, 8:stove, 9:sink, 10:tv
    // Row 1: bed(0), fridge(2), cupboard(3), wardrobe(4)
    const r1Map = [0, 2, 3, 4];
    for (let i = 0; i < 4; i++) blitFit(keyed, row1[i], out, r1Map[i] * 64, 0, 64, 64, 3, true);
    // Row 2: shelf(5), stove(8), tv(10), table(1)
    const r2Map = [5, 8, 10, 1];
    for (let i = 0; i < 4; i++) blitFit(keyed, row2[i], out, r2Map[i] * 64, 0, 64, 64, 3, true);
    writeFileSync('public/assets/sprites/furniture-iso.png', PNG.sync.write(out));
    console.log('UPGRADED public/assets/sprites/furniture-iso.png with 8 real painted 1993 furniture sprites (704x64)');
  }
}
