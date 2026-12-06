// GĐ24 — Bake crisp isometric pixel-art sprite sheets for Hanoi 1993 Survivor,
// 4 Car types (8 dirs), 4 Hanoi Trees (Xà cừ, Phượng vĩ, Bằng lăng, Bàng), and Corpses.
// Run: node scripts/bake-world-sprites.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

mkdirSync('public/assets/sprites', { recursive: true });

function makeCanvas(w, h) {
  const png = new PNG({ width: w, height: h });
  png.data.fill(0);
  return png;
}

function setPx(png, x, y, r, g, b, a = 255) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= png.width || iy >= png.height) return;
  const idx = (iy * png.width + ix) * 4;
  if (a < 255 && png.data[idx + 3] > 0) {
    const f = a / 255;
    png.data[idx] = Math.round(png.data[idx] * (1 - f) + r * f);
    png.data[idx + 1] = Math.round(png.data[idx + 1] * (1 - f) + g * f);
    png.data[idx + 2] = Math.round(png.data[idx + 2] * (1 - f) + b * f);
    png.data[idx + 3] = Math.min(255, png.data[idx + 3] + a);
  } else {
    png.data[idx] = r;
    png.data[idx + 1] = g;
    png.data[idx + 2] = b;
    png.data[idx + 3] = a;
  }
}

function fillRect(png, x, y, w, h, col) {
  const [r, g, b, a = 255] = col;
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) setPx(png, x + dx, y + dy, r, g, b, a);
  }
}

function fillEllipse(png, cx, cy, rx, ry, col) {
  const [r, g, b, a = 255] = col;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1) setPx(png, x, y, r, g, b, a);
    }
  }
}

function outlineCell(png, ox, oy, cw, ch, col = [18, 20, 24, 240]) {
  const toOutline = [];
  const hasA = (x, y) => {
    if (x < ox || y < oy || x >= ox + cw || y >= oy + ch) return false;
    return png.data[(y * png.width + x) * 4 + 3] > 180;
  };
  for (let y = oy + 1; y < oy + ch - 1; y++) {
    for (let x = ox + 1; x < ox + cw - 1; x++) {
      if (hasA(x, y)) continue;
      if (hasA(x - 1, y) || hasA(x + 1, y) || hasA(x, y - 1) || hasA(x, y + 1)) {
        toOutline.push([x, y]);
      }
    }
  }
  for (const [x, y] of toOutline) setPx(png, x, y, col[0], col[1], col[2], col[3]);
}

// 8 compass angles matching ninjaDirIndex (0:S, 1:SE, 2:E, 3:NE, 4:N, 5:NW, 6:W, 7:SW)
const DIRS8 = [
  [0, 1], [0.7, 0.7], [1, 0], [0.7, -0.7],
  [0, -1], [-0.7, -0.7], [-1, 0], [-0.7, 0.7],
];

// --- 1. Survivor 1993 (4 cols x 8 rows, 64x64 cells) -------------------------
function bakeSurvivor1993() {
  const cell = 64;
  const png = makeCanvas(4 * cell, 8 * cell);
  for (let row = 0; row < 8; row++) {
    const [dx, dy] = DIRS8[row];
    const facingNorth = dy < -0.2;
    for (let col = 0; col < 4; col++) {
      const ox = col * cell;
      const oy = row * cell;
      const cx = ox + 32;
      const footY = oy + 52;
      const stride = col === 1 ? 3 : col === 2 ? -3 : 0;
      const bob = col === 1 || col === 2 ? 1 : 0;
      const swing = col === 3 ? 4 : 0;

      // Ground shadow
      fillEllipse(png, cx, footY + 2, 10, 4, [16, 18, 20, 90]);

      // Boots & 1993 dark trousers
      fillRect(png, cx - 5 + stride, footY - 12, 4, 12, [46, 52, 58]);
      fillRect(png, cx + 1 - stride, footY - 12, 4, 12, [38, 43, 48]);
      fillRect(png, cx - 5 + stride, footY - 3, 4, 3, [30, 26, 24]);
      fillRect(png, cx + 1 - stride, footY - 3, 4, 3, [30, 26, 24]);

      // Backpack behind torso when facing north/side
      if (facingNorth || Math.abs(dx) > 0.3) {
        const bx = cx - Math.round(dx * 5) - 5;
        fillRect(png, bx, footY - 26 - bob, 10, 13, [94, 82, 58]);
        fillRect(png, bx + 1, footY - 24 - bob, 8, 4, [118, 104, 74]);
      }

      // 1993 shirt / light olive-khaki jacket (neutral bright for clean tinting or natural wear)
      fillRect(png, cx - 6, footY - 27 - bob, 12, 15, [196, 198, 184]);
      fillRect(png, cx - 6, footY - 27 - bob, 4, 15, [218, 220, 206]); // highlight
      fillRect(png, cx + 3, footY - 27 - bob, 3, 15, [152, 156, 142]); // shade
      // Belt
      fillRect(png, cx - 6, footY - 13 - bob, 12, 2, [68, 52, 38]);

      // Arms
      const armReachX = Math.round(dx * (4 + swing));
      fillRect(png, cx - 9, footY - 25 - bob + Math.max(0, -stride), 3, 10, [176, 178, 164]);
      fillRect(png, cx + 6 + Math.round(armReachX * 0.4), footY - 25 - bob - Math.round(swing * 0.6), 3, 10, [176, 178, 164]);
      // Hands
      fillRect(png, cx + 6 + Math.round(armReachX * 0.4), footY - 16 - bob - Math.round(swing * 0.6), 3, 3, [224, 178, 136]);

      // Head + hair + face
      fillEllipse(png, cx, footY - 34 - bob, 6, 6, [226, 180, 138]);
      fillEllipse(png, cx, footY - 37 - bob, 6, 4, [38, 32, 28]); // dark Vietnamese hair
      if (!facingNorth) {
        const fx = cx + Math.round(dx * 2);
        setPx(png, fx - 2, footY - 34 - bob, 28, 24, 22);
        setPx(png, fx + 2, footY - 34 - bob, 28, 24, 22);
      } else {
        fillRect(png, cx - 5, footY - 38 - bob, 10, 8, [38, 32, 28]);
      }

      outlineCell(png, ox, oy, cell, cell);
    }
  }
  writeFileSync('public/assets/sprites/survivor-1993.png', PNG.sync.write(png));
}

// --- 2. 4 Car types x 8 iso dirs (512x1024, 128x128 cells) -------------------
function bakeCarsIso() {
  const cell = 128;
  const png = makeCanvas(4 * cell, 8 * cell);
  const specs = [
    { len: 36, wid: 18, cab: 18, roof: [212, 214, 218], body: [188, 192, 198], shade: [132, 138, 146] }, // sedan
    { len: 40, wid: 20, cab: 14, roof: [204, 206, 200], body: [182, 186, 178], shade: [124, 128, 122] }, // pickup
    { len: 42, wid: 21, cab: 30, roof: [220, 218, 212], body: [196, 194, 188], shade: [138, 136, 130] }, // van
    { len: 37, wid: 19, cab: 15, roof: [224, 216, 216], body: [204, 192, 192], shade: [142, 130, 130] }, // sports
  ];
  for (let row = 0; row < 8; row++) {
    const ang = (row * Math.PI) / 4;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    // Project 3D local car point (lx along length, ly across width, lz up) into iso pixel offset
    const proj = (lx, ly, lz) => {
      const wx = lx * ca - ly * sa;
      const wy = lx * sa + ly * ca;
      return [(wx - wy) * 0.866, (wx + wy) * 0.5 - lz];
    };
    for (let col = 0; col < 4; col++) {
      const sp = specs[col];
      const ox = col * cell;
      const oy = row * cell;
      const cx = ox + 64;
      const cy = oy + 72;

      // Shadow
      for (let lx = -sp.len; lx <= sp.len; lx += 2) {
        for (let ly = -sp.wid; ly <= sp.wid; ly += 2) {
          const [px, py] = proj(lx, ly, 0);
          fillRect(png, cx + px - 1, cy + py + 2, 3, 3, [14, 16, 20, 110]);
        }
      }

      // Wheels (4 corners)
      for (const wl of [-sp.len * 0.62, sp.len * 0.62]) {
        for (const ww of [-sp.wid * 0.92, sp.wid * 0.92]) {
          const [px, py] = proj(wl, ww, 3);
          fillEllipse(png, cx + px, cy + py, 5, 4, [28, 30, 34]);
        }
      }

      // Lower chassis body (layered z = 4..13)
      for (let z = 4; z <= 13; z += 1.5) {
        const isTop = z >= 12;
        const c = isTop ? sp.body : sp.shade;
        for (let lx = -sp.len; lx <= sp.len; lx += 2) {
          for (let ly = -sp.wid; ly <= sp.wid; ly += 2) {
            const [px, py] = proj(lx, ly, z);
            fillRect(png, cx + px - 1, cy + py - 1, 3, 3, c);
          }
        }
      }

      // Pickup open bed darker floor
      if (col === 1) {
        for (let lx = -sp.len + 4; lx <= -4; lx += 2) {
          for (let ly = -sp.wid + 4; ly <= sp.wid - 4; ly += 2) {
            const [px, py] = proj(lx, ly, 13.5);
            fillRect(png, cx + px - 1, cy + py - 1, 3, 3, [62, 64, 66]);
          }
        }
      }

      // Cabin + windshield + roof (z = 14..22)
      const cabStart = col === 1 ? -2 : -sp.cab * 0.65;
      const cabEnd = col === 1 ? sp.cab * 0.85 : sp.cab * 0.55;
      for (let z = 14; z <= 22; z += 1.5) {
        const isRoof = z >= 20.5;
        const c = isRoof ? sp.roof : [68, 92, 112]; // glass windows
        for (let lx = cabStart; lx <= cabEnd; lx += 2) {
          for (let ly = -sp.wid * 0.78; ly <= sp.wid * 0.78; ly += 2) {
            const [px, py] = proj(lx, ly, z);
            fillRect(png, cx + px - 1, cy + py - 1, 3, 3, c);
          }
        }
      }

      // Headlights (front +len) & taillights (rear -len)
      for (const ww of [-sp.wid * 0.65, sp.wid * 0.65]) {
        const [fx, fy] = proj(sp.len, ww, 9);
        fillEllipse(png, cx + fx, cy + fy, 3, 2, [248, 236, 178]);
        const [rx, ry] = proj(-sp.len, ww, 9);
        fillEllipse(png, cx + rx, cy + ry, 3, 2, [206, 52, 46]);
      }

      outlineCell(png, ox, oy, cell, cell, [18, 22, 26, 220]);
    }
  }
  writeFileSync('public/assets/sprites/cars-iso.png', PNG.sync.write(png));
}

// --- 3. 4 Hanoi 1993 Trees (384x96, 96x96 cells) -----------------------------
function bakeTreesIso() {
  const cell = 96;
  const png = makeCanvas(4 * cell, cell);
  const variants = [
    // 0: Xà cừ (deep broad green)
    { trunk: [72, 54, 40], dark: [36, 62, 34], mid: [52, 88, 44], hi: [76, 118, 58], blossom: null },
    // 1: Phượng vĩ (Hanoi summer flame red-orange)
    { trunk: [76, 58, 44], dark: [42, 66, 36], mid: [58, 92, 46], hi: [82, 118, 56], blossom: [216, 74, 46] },
    // 2: Bằng lăng (Hanoi violet-purple blossoms)
    { trunk: [74, 58, 46], dark: [42, 64, 38], mid: [60, 88, 50], hi: [80, 112, 64], blossom: [164, 112, 198] },
    // 3: Cây bàng ven hồ (tiered bright olive green)
    { trunk: [68, 52, 38], dark: [46, 70, 34], mid: [68, 102, 46], hi: [96, 134, 62], blossom: null },
  ];
  for (let col = 0; col < 4; col++) {
    const v = variants[col];
    const ox = col * cell;
    const cx = ox + 48;
    const baseY = 82;
    // Trunk + roots
    fillRect(png, cx - 4, baseY - 28, 8, 28, v.trunk);
    fillRect(png, cx - 2, baseY - 28, 3, 28, [v.trunk[0] + 18, v.trunk[1] + 14, v.trunk[2] + 10]);
    fillRect(png, cx - 7, baseY - 3, 14, 4, v.trunk);

    // Layered pixel foliage clusters
    const clusters = [
      [0, -40, 26, 18],
      [-14, -34, 17, 13],
      [14, -34, 17, 13],
      [0, -52, 20, 14],
      [-10, -46, 14, 11],
      [10, -46, 14, 11],
    ];
    for (const [dx, dy, rx, ry] of clusters) fillEllipse(png, cx + dx, baseY + dy + 3, rx, ry, v.dark);
    for (const [dx, dy, rx, ry] of clusters) fillEllipse(png, cx + dx, baseY + dy, rx - 2, ry - 2, v.mid);
    for (const [dx, dy, rx, ry] of clusters) fillEllipse(png, cx + dx - 3, baseY + dy - 3, rx * 0.6, ry * 0.55, v.hi);

    // Blossoms for Phượng vĩ / Bằng lăng
    if (v.blossom) {
      for (let i = 0; i < 18; i++) {
        const bx = cx + Math.round(Math.sin(i * 2.4 + col) * 20);
        const by = baseY - 42 + Math.round(Math.cos(i * 1.9 + col) * 14);
        fillEllipse(png, bx, by, 4, 3, v.blossom);
      }
    }
    outlineCell(png, ox, 0, cell, cell, [16, 22, 16, 200]);
  }
  writeFileSync('public/assets/sprites/trees-iso.png', PNG.sync.write(png));
}

// --- 4. Corpses (3 cols x 2 rows, 64x64 cells) -------------------------------
function bakeCorpsesIso() {
  const cell = 64;
  const png = makeCanvas(3 * cell, 2 * cell);
  const shirts = [[116, 128, 110], [136, 98, 86], [96, 110, 124]];
  for (let row = 0; row < 2; row++) {
    const flip = row === 0 ? 1 : -1;
    for (let col = 0; col < 3; col++) {
      const ox = col * cell;
      const oy = row * cell;
      const cx = ox + 32;
      const cy = oy + 36;
      // Dark blood pool
      fillEllipse(png, cx, cy + 2, 16, 8, [92, 18, 18, 190]);
      // Lying torso & legs
      fillRect(png, cx - 10 * flip, cy - 4, 12 * flip, 7, shirts[col]);
      fillRect(png, cx + 1 * flip, cy - 2, 10 * flip, 5, [52, 56, 62]);
      // Head
      fillEllipse(png, cx - 12 * flip, cy - 1, 5, 4, [132, 152, 124]);
      outlineCell(png, ox, oy, cell, cell, [22, 16, 16, 210]);
    }
  }
  writeFileSync('public/assets/sprites/corpses-iso.png', PNG.sync.write(png));
}

bakeSurvivor1993();
bakeCarsIso();
bakeTreesIso();
bakeCorpsesIso();
console.log('Baked GĐ24 world sprites: survivor-1993.png, cars-iso.png, trees-iso.png, corpses-iso.png');
