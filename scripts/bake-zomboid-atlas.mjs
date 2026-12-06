// GĐ43 — Bake crisp 2:1 isometric Project Zomboid-style sprite atlases for
// Hanoi 1993 interior furniture (11 types) & street/base props (8 types).
// Zero external dependencies beyond pngjs (already in devDependencies).
// Run: node scripts/bake-zomboid-atlas.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

mkdirSync('public/assets/sprites', { recursive: true });

const CELL = 64;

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
    png.data[idx + 3] = Math.min(255, Math.round(png.data[idx + 3] + a * (1 - png.data[idx + 3] / 255)));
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

function drawLine(png, x0, y0, x1, y1, col) {
  const [r, g, b, a = 255] = col;
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    setPx(png, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, g, b, a);
  }
}

function fillPoly(png, pts, col, grain = 0) {
  const [r, g, b, a = 255] = col;
  let minY = Infinity, maxY = -Infinity;
  for (const [, y] of pts) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((u, v) => u - v);
    for (let k = 0; k < xs.length - 1; k += 2) {
      for (let x = Math.floor(xs[k]); x <= Math.ceil(xs[k + 1]); x++) {
        const d = grain > 0 ? ((((x * 73 + y * 151) & 15) - 7) * grain) : 0;
        setPx(
          png,
          x,
          y,
          Math.max(0, Math.min(255, Math.round(r + d))),
          Math.max(0, Math.min(255, Math.round(g + d))),
          Math.max(0, Math.min(255, Math.round(b + d))),
          a,
        );
      }
    }
  }
}

function strokePoly(png, pts, col) {
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    drawLine(png, x1, y1, x2, y2, col);
  }
}

function isoPt(cx, cy, wx, wy, wz) {
  // Exact 2:1 isometric cell coordinates
  return [cx + (wx - wy), cy + (wx + wy) * 0.5 - wz];
}

function drawIsoBox(png, cx, cy, hw, hd, h, topCol, rightCol, leftCol, z0 = 0, grain = 1.2) {
  const p00 = isoPt(cx, cy, -hw, -hd, z0);
  const p10 = isoPt(cx, cy, hw, -hd, z0);
  const p11 = isoPt(cx, cy, hw, hd, z0);
  const p01 = isoPt(cx, cy, -hw, hd, z0);
  const t00 = isoPt(cx, cy, -hw, -hd, z0 + h);
  const t10 = isoPt(cx, cy, hw, -hd, z0 + h);
  const t11 = isoPt(cx, cy, hw, hd, z0 + h);
  const t01 = isoPt(cx, cy, -hw, hd, z0 + h);

  // Soft AO shadow beneath base
  if (z0 === 0) {
    const s00 = isoPt(cx, cy + 2, -hw - 2, -hd - 2, 0);
    const s10 = isoPt(cx, cy + 2, hw + 2, -hd - 2, 0);
    const s11 = isoPt(cx, cy + 2, hw + 2, hd + 2, 0);
    const s01 = isoPt(cx, cy + 2, -hw - 2, hd + 2, 0);
    fillPoly(png, [s00, s10, s11, s01], [12, 14, 16, 72], 0);
  }

  // Left-front face (+y)
  fillPoly(png, [p01, p11, t11, t01], leftCol, grain);
  // Right-front face (+x)
  fillPoly(png, [p10, p11, t11, t10], rightCol, grain);
  // Top face
  fillPoly(png, [t00, t10, t11, t01], topCol, grain);

  // Subtle Zomboid edge highlights & dark corner ink
  drawLine(png, t00[0], t00[1], t10[0], t10[1], [255, 255, 245, 55]);
  drawLine(png, t00[0], t00[1], t01[0], t01[1], [255, 255, 245, 55]);
  drawLine(png, t11[0], t11[1], p11[0], p11[1], [20, 22, 24, 110]);
  strokePoly(png, [t00, t10, p10, p11, p01, t01], [22, 24, 26, 200]);
  return { p00, p10, p11, p01, t00, t10, t11, t01 };
}

// --- 1. Furniture Atlas (11 cells x 64x64) -----------------------------------
function bakeFurnitureAtlas() {
  const png = makeCanvas(11 * CELL, CELL);
  const cy = 46;

  // 0: bed (giường gỗ + chiếu cói + chăn con công đỏ-xanh + gối trắng)
  {
    const cx = 0 * CELL + 32;
    drawIsoBox(png, cx, cy, 16, 11, 7, [142, 102, 64], [108, 74, 44], [88, 58, 34]);
    // Mattress + bamboo mat (chiếu cói)
    drawIsoBox(png, cx, cy, 14, 9, 4, [208, 194, 148], [170, 156, 118], [150, 136, 102], 7, 1.5);
    // Blanket (chăn con công đỏ trầm)
    const b0 = isoPt(cx, cy, -2, -9, 11.5);
    const b1 = isoPt(cx, cy, 14, -9, 11.5);
    const b2 = isoPt(cx, cy, 14, 9, 11.5);
    const b3 = isoPt(cx, cy, -2, 9, 11.5);
    fillPoly(png, [b0, b1, b2, b3], [152, 58, 52], 1.8);
    // Pillow
    const pw0 = isoPt(cx, cy, -12, -6, 11.5);
    const pw1 = isoPt(cx, cy, -5, -6, 11.5);
    const pw2 = isoPt(cx, cy, -5, 6, 11.5);
    const pw3 = isoPt(cx, cy, -12, 6, 11.5);
    fillPoly(png, [pw0, pw1, pw2, pw3], [224, 222, 210], 0.8);
    // Wooden headboard
    drawIsoBox(png, cx - 14, cy - 7, 2, 11, 14, [126, 86, 52], [96, 62, 36], [78, 48, 26], 4, 1);
  }

  // 1: table (bàn gỗ nâu + ấm trà + 2 chén)
  {
    const cx = 1 * CELL + 32;
    fillEllipse(png, cx, cy + 2, 18, 9, [12, 14, 16, 68]);
    // 4 legs
    for (const [lx, ly] of [[-11, -7], [11, -7], [11, 7], [-11, 7]]) {
      const a = isoPt(cx, cy, lx, ly, 0);
      const b = isoPt(cx, cy, lx, ly, 12);
      drawLine(png, a[0], a[1], b[0], b[1], [86, 58, 34]);
      drawLine(png, a[0] + 1, a[1], b[0] + 1, b[1], [62, 40, 22]);
    }
    drawIsoBox(png, cx, cy, 14, 10, 3, [156, 112, 68], [118, 82, 46], [96, 64, 34], 12, 1.5);
    // Ceramic teapot
    const tp = isoPt(cx, cy, 2, -1, 16);
    fillEllipse(png, tp[0], tp[1], 3.5, 2.5, [198, 206, 210]);
    fillRect(png, tp[0] - 1, tp[1] - 3, 2, 2, [130, 146, 160]);
  }

  // 2: fridge (tủ lạnh Liên Xô bo góc trắng ngà + tay nắm inox)
  {
    const cx = 2 * CELL + 32;
    const f = drawIsoBox(png, cx, cy, 9, 9, 28, [212, 218, 220], [174, 184, 190], [148, 160, 168], 0, 0.7);
    // Freezer door seam
    const s1 = isoPt(cx, cy, -9, 9, 19);
    const s2 = isoPt(cx, cy, 9, 9, 19);
    const s3 = isoPt(cx, cy, 9, -9, 19);
    drawLine(png, s1[0], s1[1], s2[0], s2[1], [82, 92, 98]);
    drawLine(png, s2[0], s2[1], s3[0], s3[1], [96, 108, 114]);
    // Chrome handle
    const h1 = isoPt(cx, cy, 5, 9.2, 24);
    const h2 = isoPt(cx, cy, 5, 9.2, 14);
    drawLine(png, h1[0], h1[1], h2[0], h2[1], [64, 70, 76]);
    drawLine(png, h1[0] - 1, h1[1], h2[0] - 1, h2[1], [235, 240, 244]);
    void f;
  }

  // 3: cupboard (tủ chạn bếp gỗ cửa lưới)
  {
    const cx = 3 * CELL + 32;
    drawIsoBox(png, cx, cy, 12, 8, 22, [134, 96, 58], [104, 72, 42], [84, 56, 32], 0, 1.4);
    // Mesh door panels on left-front face
    const m1 = isoPt(cx, cy, -9, 8.2, 18);
    const m2 = isoPt(cx, cy, -1, 8.2, 18);
    const m3 = isoPt(cx, cy, -1, 8.2, 6);
    const m4 = isoPt(cx, cy, -9, 8.2, 6);
    fillPoly(png, [m1, m2, m3, m4], [64, 58, 48], 2.4);
    const n1 = isoPt(cx, cy, 1, 8.2, 18);
    const n2 = isoPt(cx, cy, 9, 8.2, 18);
    const n3 = isoPt(cx, cy, 9, 8.2, 6);
    const n4 = isoPt(cx, cy, 1, 8.2, 6);
    fillPoly(png, [n1, n2, n3, n4], [64, 58, 48], 2.4);
  }

  // 4: wardrobe (tủ quần áo gỗ lim cánh gương)
  {
    const cx = 4 * CELL + 32;
    drawIsoBox(png, cx, cy, 11, 8, 29, [104, 68, 44], [80, 50, 32], [64, 38, 24], 0, 1.2);
    // Mirror strip
    const g1 = isoPt(cx, cy, -2, 8.2, 24);
    const g2 = isoPt(cx, cy, 6, 8.2, 24);
    const g3 = isoPt(cx, cy, 6, 8.2, 8);
    const g4 = isoPt(cx, cy, -2, 8.2, 8);
    fillPoly(png, [g1, g2, g3, g4], [148, 174, 188], 0.5);
    drawLine(png, g1[0], g1[1] + 2, g2[0], g2[1] + 6, [220, 236, 242, 180]);
  }

  // 5: shelf (kệ sách gỗ nhiều tầng sách màu trầm)
  {
    const cx = 5 * CELL + 32;
    drawIsoBox(png, cx, cy, 12, 6, 24, [126, 98, 66], [96, 72, 46], [76, 56, 36], 0, 1.3);
    const bookCols = [[138, 56, 48], [62, 92, 126], [84, 118, 68], [164, 134, 64]];
    for (let row = 0; row < 3; row++) {
      const bz = 5 + row * 6;
      const b1 = isoPt(cx, cy, -10, 6.2, bz + 4);
      const b2 = isoPt(cx, cy, 10, 6.2, bz + 4);
      const b3 = isoPt(cx, cy, 10, 6.2, bz);
      const b4 = isoPt(cx, cy, -10, 6.2, bz);
      fillPoly(png, [b1, b2, b3, b4], [42, 34, 26], 0);
      for (let bi = 0; bi < 4; bi++) {
        const bx = -9 + bi * 4.5;
        const c1 = isoPt(cx, cy, bx, 6.3, bz + 3.6);
        const c2 = isoPt(cx, cy, bx + 3.4, 6.3, bz + 3.6);
        const c3 = isoPt(cx, cy, bx + 3.4, 6.3, bz + 0.4);
        const c4 = isoPt(cx, cy, bx, 6.3, bz + 0.4);
        fillPoly(png, [c1, c2, c3, c4], bookCols[(row + bi) % bookCols.length], 0.8);
      }
    }
  }

  // 6: counter (quầy bếp / quầy hàng ốp gạch men)
  {
    const cx = 6 * CELL + 32;
    drawIsoBox(png, cx, cy, 13, 9, 15, [196, 188, 168], [156, 146, 126], [134, 124, 106], 0, 1.0);
    // Tile countertop lip
    drawIsoBox(png, cx, cy, 13.8, 9.6, 2, [216, 210, 194], [174, 166, 148], [154, 146, 130], 15, 0.5);
  }

  // 7: desk (bàn làm việc gỗ có giấy & đèn bàn xanh)
  {
    const cx = 7 * CELL + 32;
    drawIsoBox(png, cx, cy, 13, 8, 13, [148, 106, 66], [110, 76, 44], [88, 60, 34], 0, 1.3);
    // Paper sheet
    const p1 = isoPt(cx, cy, -5, -3, 13.4);
    const p2 = isoPt(cx, cy, 3, -3, 13.4);
    const p3 = isoPt(cx, cy, 3, 4, 13.4);
    const p4 = isoPt(cx, cy, -5, 4, 13.4);
    fillPoly(png, [p1, p2, p3, p4], [228, 224, 208], 0);
    // Vintage green desk lamp
    const lp = isoPt(cx, cy, 7, -3, 18);
    drawLine(png, lp[0], lp[1] + 5, lp[0], lp[1], [54, 58, 62]);
    fillEllipse(png, lp[0], lp[1], 4, 2.5, [62, 136, 84]);
  }

  // 8: stove (bếp gas / bếp dầu 2 lò có kiềng sắt)
  {
    const cx = 8 * CELL + 32;
    drawIsoBox(png, cx, cy, 11, 9, 14, [82, 92, 104], [60, 68, 78], [46, 52, 60], 0, 0.8);
    // 2 burners
    for (const bx of [-4.5, 4.5]) {
      const bp = isoPt(cx, cy, bx, 0, 14.4);
      fillEllipse(png, bp[0], bp[1], 3.5, 2, [24, 26, 28]);
      fillEllipse(png, bp[0], bp[1], 1.8, 1, [168, 92, 48]);
    }
    // Oven window
    const o1 = isoPt(cx, cy, -7, 9.2, 10);
    const o2 = isoPt(cx, cy, 7, 9.2, 10);
    const o3 = isoPt(cx, cy, 7, 9.2, 3);
    const o4 = isoPt(cx, cy, -7, 9.2, 3);
    fillPoly(png, [o1, o2, o3, o4], [28, 32, 36], 0);
  }

  // 9: sink (chậu rửa inox + vòi nước)
  {
    const cx = 9 * CELL + 32;
    drawIsoBox(png, cx, cy, 11, 8, 13, [186, 198, 206], [146, 158, 166], [122, 134, 142], 0, 0.6);
    // Basin recess
    const b1 = isoPt(cx, cy, -7, -4, 13.2);
    const b2 = isoPt(cx, cy, 7, -4, 13.2);
    const b3 = isoPt(cx, cy, 7, 4, 13.2);
    const b4 = isoPt(cx, cy, -7, 4, 13.2);
    fillPoly(png, [b1, b2, b3, b4], [108, 128, 140], 0);
    // Faucet
    const f0 = isoPt(cx, cy, 0, -5, 13);
    const f1 = isoPt(cx, cy, 0, -5, 18);
    const f2 = isoPt(cx, cy, 0, -1, 17);
    drawLine(png, f0[0], f0[1], f1[0], f1[1], [218, 224, 228]);
    drawLine(png, f1[0], f1[1], f2[0], f2[1], [218, 224, 228]);
  }

  // 10: tv (tivi CRT vỏ gỗ 1993 + ăng-ten râu)
  {
    const cx = 10 * CELL + 32;
    drawIsoBox(png, cx, cy, 10, 7, 7, [104, 72, 46], [78, 52, 32], [62, 40, 24], 0, 1.0); // stand
    drawIsoBox(png, cx, cy, 9, 6.5, 12, [92, 62, 38], [68, 44, 26], [52, 34, 20], 7, 1.0); // wooden body
    // CRT glass screen
    const s1 = isoPt(cx, cy, -6.5, 6.7, 17);
    const s2 = isoPt(cx, cy, 4, 6.7, 17);
    const s3 = isoPt(cx, cy, 4, 6.7, 9);
    const s4 = isoPt(cx, cy, -6.5, 6.7, 9);
    fillPoly(png, [s1, s2, s3, s4], [48, 66, 68], 0.8);
    drawLine(png, s1[0] + 2, s1[1] + 2, s1[0] + 6, s1[1] + 4, [152, 188, 190, 160]);
    // Rabbit-ear antenna
    const ant = isoPt(cx, cy, 0, 0, 19);
    drawLine(png, ant[0], ant[1], ant[0] - 8, ant[1] - 11, [196, 202, 208]);
    drawLine(png, ant[0], ant[1], ant[0] + 7, ant[1] - 12, [196, 202, 208]);
  }

  writeFileSync('public/assets/sprites/furniture-iso.png', PNG.sync.write(png));
  console.log('WROTE public/assets/sprites/furniture-iso.png (704x64, 11 cells)');
}

// --- 2. Street & Base Props Atlas (8 cells x 64x64) --------------------------
function bakePropsAtlas() {
  const png = makeCanvas(8 * CELL, CELL);
  const cy = 48;

  // 0: stall (quán trà đá / sạp chợ bạt sọc xanh trắng + phích Rạng Đông)
  {
    const cx = 0 * CELL + 32;
    drawIsoBox(png, cx, cy, 15, 9, 10, [150, 114, 72], [116, 86, 52], [94, 68, 40], 0, 1.4);
    // Bamboo poles supporting tarp
    for (const [px, py] of [[-14, -8], [14, -8], [14, 8], [-14, 8]]) {
      const a = isoPt(cx, cy, px, py, 10);
      const b = isoPt(cx, cy, px, py, 24);
      drawLine(png, a[0], a[1], b[0], b[1], [96, 78, 46]);
    }
    // Striped blue-white Hanoi market tarp roof
    for (let i = -3; i < 3; i++) {
      const x0 = i * 5;
      const x1 = (i + 1) * 5;
      const t0 = isoPt(cx, cy, x0, -10, 24);
      const t1 = isoPt(cx, cy, x1, -10, 24);
      const t2 = isoPt(cx, cy, x1, 10, 21);
      const t3 = isoPt(cx, cy, x0, 10, 21);
      fillPoly(png, [t0, t1, t2, t3], i % 2 === 0 ? [58, 108, 156] : [214, 212, 200], 0.8);
    }
    // Red Rang Dong thermos on counter
    const rd = isoPt(cx, cy, 4, 0, 12);
    fillRect(png, rd[0] - 2, rd[1] - 5, 4, 6, [186, 52, 46]);
    fillRect(png, rd[0] - 2, rd[1] - 6, 4, 2, [224, 224, 218]);
  }

  // 1: bin (thùng rác công cộng xanh đậm)
  {
    const cx = 1 * CELL + 32;
    drawIsoBox(png, cx, cy, 7, 7, 15, [62, 108, 72], [46, 84, 54], [36, 68, 44], 0, 1.0);
    drawIsoBox(png, cx, cy, 7.6, 7.6, 3, [76, 124, 86], [54, 96, 64], [44, 78, 52], 15, 0.8);
  }

  // 2: bench (ghế đá công viên có tựa lưng)
  {
    const cx = 2 * CELL + 32;
    drawIsoBox(png, cx, cy, 16, 6, 6, [168, 166, 156], [134, 132, 122], [112, 110, 100], 0, 1.4);
    drawIsoBox(png, cx - 3, cy - 3, 16, 2, 9, [156, 154, 144], [122, 120, 110], [102, 100, 92], 6, 1.2);
  }

  // 3: lamp (cột đèn đường Hà Nội cần cong)
  {
    const cx = 3 * CELL + 32;
    fillEllipse(png, cx, cy + 2, 8, 4, [12, 14, 16, 70]);
    drawIsoBox(png, cx, cy, 3.5, 3.5, 5, [118, 120, 122], [90, 92, 96], [72, 74, 78], 0, 0.8);
    drawLine(png, cx, cy - 4, cx, cy - 39, [84, 88, 92]);
    drawLine(png, cx + 1, cy - 4, cx + 1, cy - 39, [62, 66, 70]);
    drawLine(png, cx, cy - 39, cx + 11, cy - 42, [84, 88, 92]);
    fillEllipse(png, cx + 12, cy - 41, 4, 2.2, [238, 214, 126]);
  }

  // 4: billboard (bảng tin tổ dân phố / pa-nô cổ động)
  {
    const cx = 4 * CELL + 32;
    fillEllipse(png, cx, cy + 2, 15, 6, [12, 14, 16, 68]);
    drawLine(png, cx - 10, cy, cx - 10, cy - 26, [74, 78, 82]);
    drawLine(png, cx + 10, cy - 4, cx + 10, cy - 30, [74, 78, 82]);
    const b1 = [cx - 15, cy - 12];
    const b2 = [cx + 15, cy - 19];
    const b3 = [cx + 15, cy - 36];
    const b4 = [cx - 15, cy - 29];
    fillPoly(png, [b1, b2, b3, b4], [164, 46, 40], 1.0);
    strokePoly(png, [b1, b2, b3, b4], [224, 192, 88]);
    drawLine(png, cx - 10, cy - 22, cx + 10, cy - 27, [238, 228, 198]);
    drawLine(png, cx - 8, cy - 18, cx + 7, cy - 22, [238, 228, 198]);
  }

  // 5: crate (thùng gỗ đóng nan chéo kiểu Project Zomboid)
  {
    const cx = 5 * CELL + 32;
    const c = drawIsoBox(png, cx, cy, 11, 11, 15, [164, 126, 76], [130, 96, 54], [106, 78, 42], 0, 1.6);
    // Diagonal Zomboid cross-brace on both visible sides
    drawLine(png, c.t01[0], c.t01[1], c.p11[0], c.p11[1], [76, 54, 28]);
    drawLine(png, c.p01[0], c.p01[1], c.t11[0], c.t11[1], [76, 54, 28]);
    drawLine(png, c.t10[0], c.t10[1], c.p11[0], c.p11[1], [86, 62, 34]);
    drawLine(png, c.p10[0], c.p10[1], c.t11[0], c.t11[1], [86, 62, 34]);
  }

  // 6: collector (thùng gỗ hứng mưa đai sắt + nước xanh)
  {
    const cx = 6 * CELL + 32;
    drawIsoBox(png, cx, cy, 10, 10, 16, [118, 84, 52], [94, 66, 38], [76, 52, 28], 0, 1.4);
    // Blue water surface inside top
    const w0 = isoPt(cx, cy, -8, -8, 16.2);
    const w1 = isoPt(cx, cy, 8, -8, 16.2);
    const w2 = isoPt(cx, cy, 8, 8, 16.2);
    const w3 = isoPt(cx, cy, -8, 8, 16.2);
    fillPoly(png, [w0, w1, w2, w3], [64, 134, 184], 0.8);
    // Iron hoop straps
    for (const hz of [5, 11]) {
      const a = isoPt(cx, cy, -10.2, 10.2, hz);
      const b = isoPt(cx, cy, 10.2, 10.2, hz);
      const d = isoPt(cx, cy, 10.2, -10.2, hz);
      drawLine(png, a[0], a[1], b[0], b[1], [48, 52, 58]);
      drawLine(png, b[0], b[1], d[0], d[1], [62, 66, 72]);
    }
  }

  // 7: generator (máy phát điện khung sắt sơn đỏ-xám)
  {
    const cx = 7 * CELL + 32;
    drawIsoBox(png, cx, cy, 12, 8, 12, [172, 56, 48], [134, 42, 36], [108, 34, 28], 0, 1.0);
    // Engine block + silver exhaust
    drawIsoBox(png, cx - 2, cy - 1, 7, 5, 5, [118, 124, 130], [88, 94, 100], [68, 74, 80], 12, 0.8);
    // Steel roll-cage corners
    const c1 = isoPt(cx, cy, -12, 8, 12);
    const c2 = isoPt(cx, cy, 12, 8, 12);
    const c3 = isoPt(cx, cy, 12, -8, 12);
    drawLine(png, c1[0], c1[1], c2[0], c2[1], [34, 36, 40]);
    drawLine(png, c2[0], c2[1], c3[0], c3[1], [34, 36, 40]);
  }

  writeFileSync('public/assets/sprites/props-iso.png', PNG.sync.write(png));
  console.log('WROTE public/assets/sprites/props-iso.png (512x64, 8 cells)');
}

bakeFurnitureAtlas();
bakePropsAtlas();
