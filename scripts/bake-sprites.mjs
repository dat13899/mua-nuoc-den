// GĐ21 — Deterministic 8-direction isometric pixel-art sprite sheet baker.
// Uses pngjs (already in devDependencies) to produce crisp 64x64 pixel sheets
// matching ninjapix.ts compass order (8 rows clockwise from screen-east,
// feet anchored at y=58) into public/assets/sprites/.
// Run: node scripts/bake-sprites.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';

const OUT_DIR = join('public', 'assets', 'sprites');
mkdirSync(OUT_DIR, { recursive: true });

const CELL = 64;
const DIRS = 8; // 0=E, 1=SE, 2=S, 3=SW, 4=W, 5=NW, 6=N, 7=NE

function makeSheet(cols, rows = DIRS) {
  const png = new PNG({ width: cols * CELL, height: rows * CELL });
  png.data.fill(0);
  return png;
}

function setPx(png, ox, oy, x, y, r, g, b, a = 255) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= CELL || iy < 0 || iy >= CELL) return;
  const px = ox + ix;
  const py = oy + iy;
  const idx = (py * png.width + px) * 4;
  png.data[idx] = r;
  png.data[idx + 1] = g;
  png.data[idx + 2] = b;
  png.data[idx + 3] = a;
}

function fillRect(png, ox, oy, x, y, w, h, col) {
  const [r, g, b, a = 255] = col;
  for (let yy = Math.floor(y); yy < Math.floor(y + h); yy++) {
    for (let xx = Math.floor(x); xx < Math.floor(x + w); xx++) {
      setPx(png, ox, oy, xx, yy, r, g, b, a);
    }
  }
}

function fillDisc(png, ox, oy, cx, cy, rad, col) {
  const [r, g, b, a = 255] = col;
  const r2 = rad * rad;
  for (let dy = -Math.ceil(rad); dy <= Math.ceil(rad); dy++) {
    for (let dx = -Math.ceil(rad); dx <= Math.ceil(rad); dx++) {
      if (dx * dx + dy * dy <= r2) setPx(png, ox, oy, cx + dx, cy + dy, r, g, b, a);
    }
  }
}

function drawLine(png, ox, oy, x0, y0, x1, y1, thickness, col) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    fillDisc(png, ox, oy, x, y, thickness * 0.5, col);
  }
}

function addOutlineCell(png, ox, oy, outlineCol = [16, 20, 18, 255]) {
  const mask = new Uint8Array(CELL * CELL);
  for (let y = 0; y < CELL; y++) {
    for (let x = 0; x < CELL; x++) {
      const idx = ((oy + y) * png.width + (ox + x)) * 4;
      if (png.data[idx + 3] > 200) mask[y * CELL + x] = 1;
    }
  }
  const [r, g, b, a] = outlineCol;
  for (let y = 1; y < CELL - 1; y++) {
    for (let x = 1; x < CELL - 1; x++) {
      if (mask[y * CELL + x]) continue;
      if (
        mask[(y - 1) * CELL + x] ||
        mask[(y + 1) * CELL + x] ||
        mask[y * CELL + (x - 1)] ||
        mask[y * CELL + (x + 1)]
      ) {
        setPx(png, ox, oy, x, y, r, g, b, a);
      }
    }
  }
}

function savePng(png, filename) {
  const buf = PNG.sync.write(png);
  writeFileSync(join(OUT_DIR, filename), buf);
}

// --- 1. Zombie 8-direction sprite sheets (shambler / runner / crawler) ------
function bakeZombieSheet(kind, filename) {
  const cols = 4; // 0=idle, 1=stepL, 2=stepR, 3=lunge
  const png = makeSheet(cols, DIRS);
  const skin = kind === 'runner' ? [142, 152, 118] : kind === 'crawler' ? [126, 136, 108] : [132, 148, 114];
  const skinDark = [skin[0] - 28, skin[1] - 28, skin[2] - 24];
  const shirt = [196, 196, 192]; // neutral bright grey so Phaser tint preserves per-zombie shirt color
  const shirtDark = [148, 148, 144];
  const pants = [92, 98, 106];
  const blood = [138, 34, 30];

  for (let row = 0; row < DIRS; row++) {
    const ang = (row * Math.PI) / 4; // 0 = screen-east, + = clockwise (y-down)
    const fx = Math.cos(ang);
    const fy = Math.sin(ang);
    const rx = -fy;
    const facingSouth = fy > -0.25;

    for (let col = 0; col < cols; col++) {
      const ox = col * CELL;
      const oy = row * CELL;
      const stride = col === 1 ? 1 : col === 2 ? -1 : 0;
      const lunge = col === 3 ? 1 : 0;

      if (kind === 'crawler') {
        const cx = 32 + fx * (3 + lunge * 3);
        const cy = 51 + fy * (2 + lunge * 2);
        // Dragging legs behind
        drawLine(png, ox, oy, cx - fx * 11, cy - fy * 6 + 3, cx - fx * 2, cy - fy * 1 + 2, 5, pants);
        // Low torso
        fillDisc(png, ox, oy, cx, cy, 6.5, shirt);
        fillDisc(png, ox, oy, cx, cy + 2, 5, shirtDark);
        // Reaching arms forward
        drawLine(png, ox, oy, cx + rx * 4, cy, cx + fx * (10 + stride * 2) + rx * 4, cy + fy * 6 + 2, 3.2, skin);
        drawLine(png, ox, oy, cx - rx * 4, cy, cx + fx * (10 - stride * 2) - rx * 4, cy + fy * 6 + 2, 3.2, skinDark);
        // Head low to ground
        fillDisc(png, ox, oy, cx + fx * 6, cy + fy * 3 - 3, 5, skin);
        if (facingSouth) {
          setPx(png, ox, oy, cx + fx * 7 - 2, cy + fy * 3 - 3, 190, 48, 36);
          setPx(png, ox, oy, cx + fx * 7 + 2, cy + fy * 3 - 3, 190, 48, 36);
        }
        addOutlineCell(png, ox, oy);
        continue;
      }

      const lean = kind === 'runner' ? 5 : 2 + lunge * 2;
      const bob = col === 1 || col === 2 ? -1 : 0;
      const hipX = 32;
      const hipY = 42 + bob;
      const footY = 57;

      // Legs (feet anchored cleanly on y=57..58)
      const lFootX = hipX + rx * 4 + fx * stride * (kind === 'runner' ? 7 : 4);
      const lFootY = footY + fy * stride * 3;
      const rFootX = hipX - rx * 4 - fx * stride * (kind === 'runner' ? 7 : 4);
      const rFootY = footY - fy * stride * 3;
      drawLine(png, ox, oy, hipX + rx * 3.5, hipY, lFootX, lFootY, 4.4, pants);
      drawLine(png, ox, oy, hipX - rx * 3.5, hipY, rFootX, rFootY, 4.4, pants);

      // Hunched torso
      const shX = hipX + fx * lean;
      const shY = hipY - (kind === 'runner' ? 13 : 14);
      fillRect(png, ox, oy, Math.min(hipX, shX) - 6, shY, 13, 15, shirt);
      fillRect(png, ox, oy, Math.min(hipX, shX) - 6, shY + 8, 13, 7, shirtDark);
      // Dried blood stain on chest
      fillRect(png, ox, oy, shX - 2, shY + 4, 4, 4, blood);

      // Outstretched zombie arms
      const armReach = (kind === 'runner' ? 10 : 12) + lunge * 4;
      const armSwing = stride * (kind === 'runner' ? 4 : 2);
      drawLine(
        png, ox, oy,
        shX + rx * 6, shY + 3,
        shX + rx * 6 + fx * (armReach + armSwing), shY + 5 + fy * (armReach * 0.55) - lunge * 2,
        3.4, skin,
      );
      drawLine(
        png, ox, oy,
        shX - rx * 6, shY + 3,
        shX - rx * 6 + fx * (armReach - armSwing), shY + 5 + fy * (armReach * 0.55) - lunge * 2,
        3.4, skinDark,
      );

      // Head
      const headX = shX + fx * (lean * 0.55);
      const headY = shY - 6;
      fillDisc(png, ox, oy, headX, headY, 6, skin);
      fillDisc(png, ox, oy, headX, headY - 2, 5, [62, 58, 52]); // tattered hair
      if (facingSouth) {
        setPx(png, ox, oy, headX + fx * 2 - 2, headY, 198, 52, 42);
        setPx(png, ox, oy, headX + fx * 2 + 2, headY, 198, 52, 42);
      }

      addOutlineCell(png, ox, oy);
    }
  }
  savePng(png, filename);
}

// --- 2. Hanoi 1993 two-wheelers (bicycle / Cub 81 / Minsk) 8 directions -----
function bakeBikesSheet(filename) {
  const cols = 3; // 0=bicycle, 1=cub50, 2=minsk
  const png = makeSheet(cols, DIRS);
  const palettes = [
    { frame: [48, 108, 78], accent: [190, 196, 200], seat: [52, 38, 28], thick: 2.6 }, // Phượng Hoàng
    { frame: [62, 108, 142], accent: [220, 214, 196], seat: [42, 42, 46], thick: 4.2 }, // Cub 81
    { frame: [142, 58, 42], accent: [170, 174, 180], seat: [34, 34, 38], thick: 5.0 }, // Minsk Khờ
  ];

  for (let row = 0; row < DIRS; row++) {
    const ang = (row * Math.PI) / 4;
    const fx = Math.cos(ang);
    const fy = Math.sin(ang) * 0.6; // iso foreshortening
    const rx = -Math.sin(ang);
    const ry = Math.cos(ang) * 0.6;

    for (let col = 0; col < cols; col++) {
      const ox = col * CELL;
      const oy = row * CELL;
      const pal = palettes[col];
      const cx = 32;
      const cy = 44;
      const len = col === 0 ? 15 : col === 1 ? 16 : 18;

      const fwx = cx + fx * len;
      const fwy = cy + fy * len;
      const rwx = cx - fx * len;
      const rwy = cy - fy * len;

      // Rubber tires + rim hubs
      fillDisc(png, ox, oy, fwx, fwy + 4, col === 0 ? 5.5 : 6.2, [28, 30, 32]);
      fillDisc(png, ox, oy, fwx, fwy + 4, 2.2, pal.accent);
      fillDisc(png, ox, oy, rwx, rwy + 4, col === 0 ? 5.5 : 6.2, [28, 30, 32]);
      fillDisc(png, ox, oy, rwx, rwy + 4, 2.2, pal.accent);

      // Chassis / body
      drawLine(png, ox, oy, rwx, rwy - 1, fwx, fwy - 3, pal.thick, pal.frame);
      if (col > 0) {
        // Cub leg-shield or Minsk tank
        fillDisc(png, ox, oy, cx + fx * 6, cy + fy * 6 - 5, col === 1 ? 5.5 : 4.5, col === 1 ? pal.accent : pal.frame);
      }
      // Seat & rear rack
      drawLine(png, ox, oy, cx - fx * 7, cy - fy * 7 - 5, cx + fx * 1, cy + fy * 1 - 5, 4.5, pal.seat);
      // Handlebars
      const hbx = cx + fx * (len * 0.72);
      const hby = cy + fy * (len * 0.72) - 10;
      drawLine(png, ox, oy, hbx - rx * 6, hby - ry * 6, hbx + rx * 6, hby + ry * 6, 2.4, pal.accent);
      // Headlight lamp
      fillDisc(png, ox, oy, hbx + fx * 3, hby + fy * 2 + 1, 2.2, [238, 224, 152]);

      addOutlineCell(png, ox, oy);
    }
  }
  savePng(png, filename);
}

// --- 3. Held weapon 8-direction overlay (blade / blunt / pistol / rifle) ----
function bakeWeaponsSheet(filename) {
  const cols = 4; // 0=blade, 1=blunt, 2=pistol, 3=rifle/shotgun
  const png = makeSheet(cols, DIRS);

  for (let row = 0; row < DIRS; row++) {
    const ang = (row * Math.PI) / 4;
    const fx = Math.cos(ang);
    const fy = Math.sin(ang);
    for (let col = 0; col < cols; col++) {
      const ox = col * CELL;
      const oy = row * CELL;
      const sx = 32 + fx * 7;
      const sy = 37 + fy * 5;
      if (col === 0) {
        drawLine(png, ox, oy, sx, sy, sx + fx * 16, sy + fy * 13, 2.2, [206, 214, 222]);
        drawLine(png, ox, oy, sx - fx * 3, sy - fy * 2, sx + fx * 2, sy + fy * 2, 3.0, [92, 62, 38]);
      } else if (col === 1) {
        drawLine(png, ox, oy, sx - fx * 2, sy - fy * 2, sx + fx * 15, sy + fy * 12, 3.4, [138, 102, 64]);
        fillDisc(png, ox, oy, sx + fx * 15, sy + fy * 12, 2.6, [168, 174, 180]);
      } else if (col === 2) {
        drawLine(png, ox, oy, sx, sy, sx + fx * 9, sy + fy * 7, 2.8, [72, 78, 86]);
      } else {
        drawLine(png, ox, oy, sx - fx * 4, sy - fy * 3, sx + fx * 5, sy + fy * 4, 3.4, [112, 76, 46]);
        drawLine(png, ox, oy, sx + fx * 3, sy + fy * 2, sx + fx * 18, sy + fy * 14, 2.8, [64, 70, 78]);
      }
      addOutlineCell(png, ox, oy);
    }
  }
  savePng(png, filename);
}

bakeZombieSheet('shambler', 'zombie-shambler.png');
bakeZombieSheet('runner', 'zombie-runner.png');
bakeZombieSheet('crawler', 'zombie-crawler.png');
bakeBikesSheet('bikes-iso.png');
bakeWeaponsSheet('weapons-hand.png');
console.log('Baked 5 deterministic 8-dir pixel sprite sheets into public/assets/sprites/');
