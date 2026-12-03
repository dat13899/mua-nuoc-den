// Hero drawn at NATIVE game resolution: 32x32 frame, 1 art px = 1 virtual px (2 world units).
// The sheet stores each art pixel as a 2x2 block (64x64 frames, same JSON as hero_v11), so the
// game's 2:1 nearest downsample gives back exactly this art, with no loss.
const fs = require('fs');
const { PNG } = require('../../node_modules/pngjs');
const OUT = __dirname + '/';

const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.c = new Array(w * h).fill(null); this.glow = []; }
  px(x, y, c) { x = Math.round(x); y = Math.round(y); if (c && x >= 0 && y >= 0 && x < this.w && y < this.h) this.c[y * this.w + x] = c; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c); }
  fx(x, y, c) { this.glow.push([x, y, c]); }
  /** ASCII pixel map at (x0, y0); '.' is transparent, other chars come from pal */
  map(x0, y0, rows, pal) { rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.' && pal[ch]) this.px(x0 + i, y0 + j, pal[ch]); })); }
  finish() {
    const src = this.c.slice();
    const at = (x, y) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? null : src[y * this.w + x]);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (src[y * this.w + x]) continue;
      const n = at(x, y + 1) || at(x, y - 1) || at(x - 1, y) || at(x + 1, y);
      if (n) { const [r, g, b] = hex(n); this.c[y * this.w + x] = toHex(r * 0.3, g * 0.26, b * 0.3 + 8); }
    }
    for (const [x, y, c] of this.glow) this.px(x, y, c);
  }
}

const P = {
  h: '#2a1c26', H: '#44303c', L: '#6a4c58',
  s: '#b3714a', S: '#d5966a', F: '#efb988', B: '#e5846c',
  E: '#1c1218', I: '#6e3e26', i: '#a2623a', w: '#ffffff', M: '#7c2a28',
  K: '#24222c', W: '#ece6d6',
};
const A = ['#1c2c4e', '#2e4a7a', '#4668a4', '#7a9ad0']; // áo bà ba ramp
const Q = ['#17151e', '#292732', '#3e3b49'];            // trousers
const T = '#35b09c', T2 = '#6ce0cc', RC = '#e03c2c', G = '#f2c444';

// 16 wide x 15 tall chibi head, front view, symmetric about the gap between cols 7 and 8.
const HEAD = [
  '......hHHh......',
  '....hhHLLHhh....',
  '..hhHLLLLLLHhh..',
  '.hhHLLHHHHLLHhh.',
  '.hKWKWKWKWKWKWh.',
  '.hWKWKWKWKWKWKh.',
  '.hhHhFFSSFFhHhh.',
  '.hFEEEFFFFEEEFh.',
  '.hFEwIFFFFEwIFh.',
  '.hSEIIFFFFEIIFh.',
  '.hSsisFFFFsisFh.',
  '.hSBSFFssFFSBSh.',
  '..hSSFMFFMFSSh..',
  '...hSSFMMFSSh...',
  '....hssSSSSssh..',
];
function headRows(blink) {
  const rows = HEAD.slice();
  if (blink) {
    rows[7] = '.hFFFFFFFFFFFFh.'; rows[8] = '.hFFFFFFFFFFFFh.';
    rows[9] = '.hSEEEFFFFEEEFh.'; rows[10] = '.hSssFFFFFFssFh.';
  }
  return rows;
}

function drawFront(p, f, anim, blink) {
  const walk = anim === 'walk';
  const bob = walk ? [0, 0, -1, 0, 0, 0, -1, 0][f % 8] : anim === 'idle' ? [0, 0, 1, 0][f % 4] : 0;
  const L = walk ? [0, 1, 2, 1, 0, 0, 0, 0][f % 8] : 0; // left foot lift
  const R = walk ? [0, 0, 0, 0, 0, 1, 2, 1][f % 8] : 0;
  const arm = walk ? [0, -1, -1, 0, 0, 1, 1, 0][f % 8] : 0;
  const sway = walk ? [0, 1, 1, 0, 0, -1, -1, 0][f % 8] : [0, 0, 1, 1][f % 4];
  const yo = bob;
  // ---------- legs: black trousers rolled to the knee, bare feet pointing out
  const leg = (x, lift, dark, dir) => {
    const l1 = Math.min(lift, 1);
    p.rect(x, 24, 3, 3 - l1, dark ? Q[0] : Q[1]);
    p.rect(x, 24, 1, 3 - l1, dark ? Q[1] : Q[2]);
    p.rect(x, 26 - l1, 3, 1, dark ? Q[1] : Q[2]); // rolled cuff
    p.rect(x + 1, 27 - lift, 2, 2 + lift, dark ? P.s : P.S);
    const fx = dir < 0 ? x - 1 : x;
    p.rect(fx, 29 - lift, 4, 1, dark ? P.s : P.S);
    p.px(dir < 0 ? fx : fx + 3, 29 - lift, dark ? '#8a5436' : P.s);
    p.px(dir < 0 ? fx + 1 : fx + 2, 29 - lift, P.F);
  };
  leg(12, L, false, -1);
  leg(17, R, true, 1);
  // ---------- torso: indigo áo bà ba lit from the upper left, narrower than the head
  const ty = 17 + yo;
  p.rect(11, ty, 10, 1, A[1]); p.rect(12, ty + 1, 8, 5, A[1]); p.rect(11, ty + 6, 10, 1, A[0]);
  p.rect(11, ty, 3, 1, A[2]); p.px(11, ty, A[3]); p.px(12, ty, A[3]);
  p.rect(12, ty + 1, 1, 4, A[2]); p.px(12, ty + 2, A[3]);
  p.rect(18, ty + 1, 2, 5, A[0]);
  p.rect(15, ty, 1, 6, A[0]);                                // front opening
  for (const k of [1, 3, 5]) p.px(16, ty + k, P.W);          // cloth buttons
  p.px(15, ty, P.S); p.px(16, ty, P.S);                      // collar V
  p.rect(13, ty + 2, 2, 3, T); p.rect(13, ty + 2, 2, 1, T2); p.px(14, ty + 3, A[0]); // teal patch
  // khăn rằn sash with a knot and a tail swinging
  for (let x = 12; x <= 19; x++) { p.px(x, ty + 4, x % 2 ? P.K : P.W); p.px(x, ty + 5, x % 2 ? P.W : P.K); }
  p.rect(18, ty + 4, 2, 2, P.K); p.px(18, ty + 4, P.W);
  for (let k = 0; k < 4; k++) p.px(19 + (k > 1 ? sway : 0), ty + 6 + k, k % 2 ? P.W : P.K);
  p.px(20 + sway, ty + 9, P.W);
  // ---------- arms: sleeves pushed up, bare forearms, red cord and a gold bead
  const arm1 = (x, a, lit) => {
    p.rect(x, ty + 1 + a, 2, 3, lit ? A[2] : A[0]);
    if (lit) p.px(x, ty + 1 + a, A[3]);
    p.rect(x, ty + 4 + a, 2, 1, lit ? P.W : '#a8a498');
    p.rect(x, ty + 5 + a, 2, 2, lit ? P.S : P.s);
    p.px(x + (lit ? 0 : 1), ty + 6 + a, RC);
    p.rect(x, ty + 7 + a, 2, 2, lit ? P.F : P.S);
  };
  arm1(9, -arm > 0 ? 0 : arm, true);
  arm1(21, arm > 0 ? 0 : -arm, false);
  p.px(9, ty + 6, G);
  // ---------- head
  const hy = 2 + yo;
  p.map(8, hy, headRows(blink), P);
  // knot of the khăn at the left temple and two tails fluttering
  p.px(8, hy + 4, P.K); p.px(7, hy + 4, P.W); p.px(7, hy + 5, P.K);
  p.px(7, hy + 6, P.W); p.px(6 - sway, hy + 7, P.K); p.px(6 - sway, hy + 8, P.W);
}

function frameFront(f, anim, blink) {
  const p = new Pix(32, 32);
  drawFront(p, f, anim, blink);
  p.finish();
  return p;
}

// ------------------------------------------------------------------ sheet
const meta = JSON.parse(fs.readFileSync(__dirname + '/../../public/assets/pixel/hero_v11.json', 'utf8'));
const sheet = new PNG({ width: 512, height: 1920 });
function put(p, row, col) {
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const c = p.c[y * 32 + x];
    if (!c) continue;
    const [r, g, b] = hex(c);
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const i = ((row * 64 + y * 2 + dy) * 512 + col * 64 + x * 2 + dx) * 4;
      sheet.data[i] = r; sheet.data[i + 1] = g; sheet.data[i + 2] = b; sheet.data[i + 3] = 255;
    }
  }
}
for (const [name, a] of Object.entries(meta.anims)) {
  const kind = name.startsWith('walk') || name.startsWith('wade') ? 'walk' : 'idle';
  for (let f = 0; f < a.frames; f++) put(frameFront(f, kind, kind === 'idle' && f === 3 && name.startsWith('idle')), a.row, f);
}
fs.writeFileSync(OUT + 'hero_native_sheet.png', PNG.sync.write(sheet));

// ------------------------------------------------------------------ previews
// (1) the native art at 12x, (2) exactly what the game shows after its 2:1 nearest downsample
function strip(cells, Z, name) {
  const out = new PNG({ width: cells.length * 32 * Z, height: 32 * Z });
  for (let i = 0; i < out.data.length; i += 4) { out.data[i] = 112; out.data[i + 1] = 130; out.data[i + 2] = 86; out.data[i + 3] = 255; }
  cells.forEach((p, k) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const c = p.c[y * 32 + x];
      if (!c) continue;
      const [r, g, b] = hex(c);
      for (let dy = 0; dy < Z; dy++) for (let dx = 0; dx < Z; dx++) {
        const i = ((y * Z + dy) * out.width + (k * 32 + x) * Z + dx) * 4;
        out.data[i] = r; out.data[i + 1] = g; out.data[i + 2] = b; out.data[i + 3] = 255;
      }
    }
  });
  fs.writeFileSync(OUT + name, PNG.sync.write(out));
}
strip([frameFront(0, 'idle', false), frameFront(3, 'idle', true), frameFront(0, 'walk'), frameFront(2, 'walk'), frameFront(4, 'walk'), frameFront(6, 'walk')], 12, 'hero_native_preview.png');
console.log('ok');
